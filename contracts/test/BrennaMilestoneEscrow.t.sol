// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {StdInvariant} from "forge-std/StdInvariant.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {BrennaMilestoneEscrow} from "../src/BrennaMilestoneEscrow.sol";

contract TestAsset is ERC20 {
    BrennaMilestoneEscrow private hook;
    bytes4 public reentryError;

    constructor() ERC20("Test USDC", "TEST_USDC_6DEC") {}

    function decimals() public pure override returns (uint8) { return 6; }
    function mint(address to, uint256 amount) external { _mint(to, amount); }
    function arm(BrennaMilestoneEscrow escrow) external { hook = escrow; }

    function transfer(address to, uint256 amount) public override returns (bool) {
        if (address(hook) != address(0)) {
            try hook.release(bytes32(0), 0, 0) {
                revert("unexpected callback success");
            } catch (bytes memory reason) {
                reentryError = bytes4(reason);
            }
        }
        return super.transfer(to, amount);
    }
}

contract BrennaMilestoneEscrowTest is Test {
    TestAsset private token;
    BrennaMilestoneEscrow private escrow;
    address private constant PAYER = address(0x1001);
    address private constant RECIPIENT = address(0x1002);
    address private constant RESOLVER = address(0x1003);
    uint256 private constant FIRST = 4_000_000;
    uint256 private constant SECOND = 6_000_000;
    bytes32 private id;

    function setUp() public {
        token = new TestAsset();
        escrow = new BrennaMilestoneEscrow(token, address(this), address(this), address(this), RESOLVER);
        uint256[] memory amounts = new uint256[](2);
        amounts[0] = FIRST;
        amounts[1] = SECOND;
        token.mint(PAYER, FIRST + SECOND);
        vm.startPrank(PAYER);
        token.approve(address(escrow), FIRST + SECOND);
        id = escrow.fund(RECIPIENT, amounts, 0);
        vm.stopPrank();
    }

    function testUnauthorizedRelease() public {
        vm.expectRevert(BrennaMilestoneEscrow.Unauthorized.selector);
        vm.prank(RECIPIENT);
        escrow.release(id, 0, 0);
        assertEq(escrow.totalActive(), FIRST + SECOND);
    }

    function testReentryRejectedAndExactlyOnePaymentSent() public {
        token.arm(escrow);
        vm.prank(PAYER);
        escrow.release(id, 0, 1);
        assertEq(bytes32(token.reentryError()), bytes32(ReentrancyGuard.ReentrancyGuardReentrantCall.selector));
        assertEq(token.balanceOf(RECIPIENT), FIRST);
        assertEq(token.balanceOf(address(escrow)), SECOND);
        assertEq(escrow.totalActive(), SECOND);
    }

    function testReleaseCannotReplayAgainstAnotherMilestone() public {
        vm.startPrank(PAYER);
        escrow.release(id, 0, 1);
        vm.expectRevert(abi.encodeWithSelector(BrennaMilestoneEscrow.InvalidNonce.selector, 2, 1));
        escrow.release(id, 1, 1);
        vm.expectRevert(BrennaMilestoneEscrow.InvalidState.selector);
        escrow.release(id, 0, 2);
        assertEq(escrow.nextNonce(PAYER), 2);
        escrow.release(id, 1, 2);
        vm.stopPrank();
        assertEq(escrow.totalActive(), 0);
    }

    function testDisputeFreezeAndResolverRefund() public {
        vm.prank(RECIPIENT);
        escrow.dispute(id, 0, 0);
        assertEq(uint256(escrow.milestone(id, 0).state), uint256(BrennaMilestoneEscrow.State.Disputed));
        vm.expectRevert(BrennaMilestoneEscrow.InvalidState.selector);
        vm.prank(PAYER);
        escrow.release(id, 0, 1);
        vm.prank(RESOLVER);
        escrow.resolve(id, 0, true, 0);
        assertEq(uint256(escrow.milestone(id, 0).state), uint256(BrennaMilestoneEscrow.State.Refunded));
        assertEq(token.balanceOf(PAYER), FIRST);
        assertEq(escrow.totalActive(), SECOND);
    }

    function testResolverCanResumeWithoutPaying() public {
        vm.prank(RECIPIENT);
        escrow.dispute(id, 0, 0);
        vm.prank(RESOLVER);
        escrow.resolve(id, 0, false, 0);
        assertEq(uint256(escrow.milestone(id, 0).state), uint256(BrennaMilestoneEscrow.State.Funded));
        assertEq(token.balanceOf(RECIPIENT), 0);
        assertEq(escrow.totalActive(), FIRST + SECOND);
        vm.prank(PAYER);
        escrow.release(id, 0, 1);
        assertEq(token.balanceOf(RECIPIENT), FIRST);
    }

    function testPauseAndBlocklistPreserveBalancesAndNonces() public {
        escrow.pause();
        vm.expectRevert(Pausable.EnforcedPause.selector);
        vm.prank(PAYER);
        escrow.release(id, 0, 1);
        vm.prank(RECIPIENT);
        escrow.dispute(id, 1, 0);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        vm.prank(RESOLVER);
        escrow.resolve(id, 1, true, 0);

        escrow.unpause();
        escrow.setBlocklisted(RECIPIENT, true);
        vm.expectRevert(abi.encodeWithSelector(BrennaMilestoneEscrow.Blocklisted.selector, RECIPIENT));
        vm.prank(PAYER);
        escrow.release(id, 0, 1);

        escrow.setBlocklisted(PAYER, true);
        vm.expectRevert(abi.encodeWithSelector(BrennaMilestoneEscrow.Blocklisted.selector, PAYER));
        vm.prank(RESOLVER);
        escrow.resolve(id, 1, true, 0);

        assertEq(escrow.nextNonce(PAYER), 1);
        assertEq(escrow.nextNonce(RESOLVER), 0);
        assertEq(token.balanceOf(address(escrow)), FIRST + SECOND);
    }
}

contract EscrowHandler {
    TestAsset private immutable token;
    BrennaMilestoneEscrow private immutable escrow;
    address private constant RECIPIENT = address(0x2001);
    bytes32[] public ids;

    constructor(TestAsset asset, BrennaMilestoneEscrow target) {
        token = asset;
        escrow = target;
        token.approve(address(escrow), type(uint256).max);
    }

    function count() external view returns (uint256) { return ids.length; }

    function fund(uint64 first, uint64 second) external {
        if (ids.length >= 64) return;
        uint256[] memory amounts = new uint256[](2);
        amounts[0] = uint256(first) + 1;
        amounts[1] = uint256(second) + 1;
        token.mint(address(this), amounts[0] + amounts[1]);
        ids.push(escrow.fund(RECIPIENT, amounts, escrow.nextNonce(address(this))));
    }

    function advance(uint256 seed, uint256 indexSeed, uint8 action) external {
        if (ids.length == 0) return;
        bytes32 id = ids[seed % ids.length];
        uint256 index = indexSeed % 2;
        BrennaMilestoneEscrow.State state = escrow.milestone(id, index).state;
        uint256 nonce = escrow.nextNonce(address(this));
        if (state == BrennaMilestoneEscrow.State.Funded) {
            if (action % 2 == 0) escrow.release(id, index, nonce);
            else escrow.dispute(id, index, nonce);
        } else if (state == BrennaMilestoneEscrow.State.Disputed) {
            escrow.resolve(id, index, action % 2 == 0, nonce);
        }
    }
}

contract BrennaMilestoneEscrowInvariantTest is StdInvariant, Test {
    TestAsset private token;
    BrennaMilestoneEscrow private escrow;
    EscrowHandler private handler;

    function setUp() public {
        token = new TestAsset();
        escrow = new BrennaMilestoneEscrow(token, address(this), address(this), address(this), address(this));
        handler = new EscrowHandler(token, escrow);
        escrow.grantRole(escrow.RESOLVER_ROLE(), address(handler));
        handler.fund(10_000_000, 20_000_000);
        bytes4[] memory selectors = new bytes4[](2);
        selectors[0] = EscrowHandler.fund.selector;
        selectors[1] = EscrowHandler.advance.selector;
        targetSelector(FuzzSelector({addr: address(handler), selectors: selectors}));
        targetContract(address(handler));
    }

    function invariant_FundConservation() public view {
        uint256 active;
        for (uint256 i; i < handler.count(); ++i) {
            bytes32 id = handler.ids(i);
            uint256 remaining;
            for (uint256 j; j < escrow.milestoneCount(id); ++j) {
                BrennaMilestoneEscrow.Milestone memory item = escrow.milestone(id, j);
                if (item.state == BrennaMilestoneEscrow.State.Funded
                    || item.state == BrennaMilestoneEscrow.State.Disputed) {
                    remaining += item.amount;
                }
            }
            (,, uint256 recorded) = escrow.escrows(id);
            assertEq(recorded, remaining);
            active += remaining;
        }
        assertEq(escrow.totalActive(), active);
        assertEq(token.balanceOf(address(escrow)), active);
    }
}
