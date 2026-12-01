// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @notice Local simulation escrow for one immutable, exact-transfer six-decimal asset.
contract BrennaMilestoneEscrow is AccessControl, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    bytes32 public constant COMPLIANCE_ROLE = keccak256("COMPLIANCE_ROLE");
    bytes32 public constant RESOLVER_ROLE = keccak256("RESOLVER_ROLE");
    uint256 public constant MAX_MILESTONES = 32;

    enum State { Unset, Funded, Disputed, Released, Refunded }

    struct Escrow {
        address payer;
        address recipient;
        uint256 remaining;
    }

    struct Milestone {
        uint256 amount;
        State state;
    }

    IERC20 public immutable asset;
    uint256 public totalActive;
    mapping(address account => uint256 nonce) public nextNonce;
    mapping(address account => bool blocked) public blocklisted;
    mapping(bytes32 id => Escrow) public escrows;
    mapping(bytes32 id => Milestone[]) private milestones;

    error InvalidAsset();
    error InvalidAddress();
    error InvalidMilestones();
    error InvalidState();
    error Unauthorized();
    error Blocklisted(address account);
    error InvalidNonce(uint256 expected, uint256 supplied);
    error InexactTransfer();

    event Funded(bytes32 indexed id, address indexed payer, address indexed recipient, uint256 amount);
    event MilestoneStateChanged(bytes32 indexed id, uint256 indexed index, State state);
    event BlocklistChanged(address indexed account, bool blocked);

    constructor(IERC20Metadata token, address admin, address pauser, address compliance, address resolver) {
        if (address(token).code.length == 0 || token.decimals() != 6) revert InvalidAsset();
        if (admin == address(0) || pauser == address(0) || compliance == address(0) || resolver == address(0)) {
            revert InvalidAddress();
        }
        asset = IERC20(address(token));
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(PAUSER_ROLE, pauser);
        _grantRole(COMPLIANCE_ROLE, compliance);
        _grantRole(RESOLVER_ROLE, resolver);
    }

    function pause() external onlyRole(PAUSER_ROLE) { _pause(); }
    function unpause() external onlyRole(PAUSER_ROLE) { _unpause(); }

    function setBlocklisted(address account, bool blocked) external onlyRole(COMPLIANCE_ROLE) {
        blocklisted[account] = blocked;
        emit BlocklistChanged(account, blocked);
    }

    function milestoneCount(bytes32 id) external view returns (uint256) {
        return milestones[id].length;
    }

    function milestone(bytes32 id, uint256 index) external view returns (Milestone memory) {
        return milestones[id][index];
    }

    function fund(address recipient, uint256[] calldata amounts, uint256 nonce)
        external nonReentrant whenNotPaused returns (bytes32 id)
    {
        if (recipient == address(0) || recipient == address(this) || recipient == msg.sender) {
            revert InvalidAddress();
        }
        _checkAllowed(msg.sender);
        _checkAllowed(recipient);
        if (amounts.length == 0 || amounts.length > MAX_MILESTONES) revert InvalidMilestones();
        _consumeNonce(nonce);
        id = keccak256(abi.encode(block.chainid, address(this), msg.sender, nonce));

        uint256 total;
        for (uint256 i; i < amounts.length; ++i) {
            if (amounts[i] == 0) revert InvalidMilestones();
            total += amounts[i];
            milestones[id].push(Milestone(amounts[i], State.Funded));
        }
        escrows[id] = Escrow(msg.sender, recipient, total);
        totalActive += total;
        uint256 beforeBalance = asset.balanceOf(address(this));
        uint256 beforePayer = asset.balanceOf(msg.sender);
        asset.safeTransferFrom(msg.sender, address(this), total);
        if (
            asset.balanceOf(address(this)) != beforeBalance + total
                || asset.balanceOf(msg.sender) + total != beforePayer
        ) revert InexactTransfer();
        emit Funded(id, msg.sender, recipient, total);
    }

    function release(bytes32 id, uint256 index, uint256 nonce) external nonReentrant whenNotPaused {
        Escrow storage escrow = escrows[id];
        if (msg.sender != escrow.payer) revert Unauthorized();
        _checkAllowed(escrow.recipient);
        _consumeNonce(nonce);
        Milestone storage item = milestones[id][index];
        if (item.state != State.Funded) revert InvalidState();
        _pay(id, index, escrow, item, escrow.recipient, State.Released);
    }

    /// @notice Either party may freeze a funded milestone, including during a global pause.
    function dispute(bytes32 id, uint256 index, uint256 nonce) external nonReentrant {
        Escrow storage escrow = escrows[id];
        if (msg.sender != escrow.payer && msg.sender != escrow.recipient) revert Unauthorized();
        _consumeNonce(nonce);
        Milestone storage item = milestones[id][index];
        if (item.state != State.Funded) revert InvalidState();
        item.state = State.Disputed;
        emit MilestoneStateChanged(id, index, State.Disputed);
    }

    function resolve(bytes32 id, uint256 index, bool refund, uint256 nonce)
        external nonReentrant whenNotPaused onlyRole(RESOLVER_ROLE)
    {
        _consumeNonce(nonce);
        Milestone storage item = milestones[id][index];
        if (item.state != State.Disputed) revert InvalidState();
        Escrow storage escrow = escrows[id];
        if (refund) {
            _checkAllowed(escrow.payer);
            _pay(id, index, escrow, item, escrow.payer, State.Refunded);
        } else {
            item.state = State.Funded;
            emit MilestoneStateChanged(id, index, State.Funded);
        }
    }

    function _pay(
        bytes32 id, uint256 index, Escrow storage escrow, Milestone storage item, address to, State terminal
    ) private {
        uint256 amount = item.amount;
        item.state = terminal;
        escrow.remaining -= amount;
        totalActive -= amount;

        uint256 beforeContract = asset.balanceOf(address(this));
        uint256 beforeRecipient = asset.balanceOf(to);
        asset.safeTransfer(to, amount);
        if (
            asset.balanceOf(address(this)) + amount != beforeContract
                || asset.balanceOf(to) != beforeRecipient + amount
        ) revert InexactTransfer();
        emit MilestoneStateChanged(id, index, terminal);
    }

    function _consumeNonce(uint256 nonce) private {
        uint256 expected = nextNonce[msg.sender];
        if (nonce != expected) revert InvalidNonce(expected, nonce);
        nextNonce[msg.sender] = expected + 1;
    }

    function _checkAllowed(address account) private view {
        if (blocklisted[account]) revert Blocklisted(account);
    }
}
