type ProductId = "marketIntelligence" | "businessTreasury" | "businessOs";
type TestPrice<Product extends ProductId> = {
  marketIntelligence: "$149/mo";
  businessTreasury: "$299/mo";
  businessOs: "$349/mo";
}[Product];

type ProductCard<Product extends ProductId> = {
  name: string;
  testPrice: TestPrice<Product>;
  description: string;
  scope: string;
};

type BusinessOsModuleId = "OS1" | "OS2" | "OS3" | "OS4" | "OS5" | "OS6" | "OS7";
type BusinessOsStage = "Find My Problems" | "Solve My Problems" | "Improve My Business";
type BusinessOsModule = { name: string; stage: BusinessOsStage; summary: string };
type ScreenState = "empty" | "loading" | "denied" | "unverified";
type Action =
  | { kind: "add_first_record"; label: string }
  | { kind: "request_access"; label: string }
  | { kind: "view_evidence"; label: string };

type StateTemplate = {
  title: string;
  description: string;
  action: Action | null;
};

type Workflow = readonly [
  "detect", "investigate", "compare", "propose", "authorize", "act",
  "independently verify", "measure", "recover",
];

interface SiteCopy {
  hero: { title: string; description: string; productLinkLabel: string };
  closedLoop: { summary: string; steps: Workflow };
  pricingNote: string;
  products: { [Product in ProductId]: ProductCard<Product> };
  bundle: { discountPercent: 10; note: string };
  businessOs: {
    tagline: string;
    onboarding: { title: string; description: string };
    modules: Record<BusinessOsModuleId, BusinessOsModule>;
  };
  states: Record<ScreenState, StateTemplate>;
  statusLabels: Record<"verified" | "acknowledged_unverified" | "pending" | "denied" | "failed", string>;
}

export const publicSiteCopy = {
  hero: {
    title: "Make decisions with a clear record.",
    description:
      "Three standalone products for market research, treasury oversight, and running a service business. Choose the one that fits your work.",
    productLinkLabel: "Explore products",
  },
  closedLoop: {
    summary:
      "Spot an issue, review the evidence, and compare options. Where action is available, propose a next step and obtain approval before acting. Independently check what happened, measure the result, and recover when a check fails.",
    steps: [
      "detect", "investigate", "compare", "propose", "authorize", "act",
      "independently verify", "measure", "recover",
    ],
  },
  pricingNote: "Test pricing in USD. Each product is available separately in the test catalog.",
  products: {
    marketIntelligence: {
      name: "Market Intelligence",
      testPrice: "$149/mo",
      description: "Review market evidence, replay historical scenarios, and compare simulated results after modeled costs.",
      scope: "Research and simulation only. Live orders are unavailable.",
    },
    businessTreasury: {
      name: "Business Treasury",
      testPrice: "$299/mo",
      description: "Review balances, obligations, and the evidence behind reconciliation.",
      scope: "Read-only oversight. Payment workflows start in local simulation, followed by testnet where enabled. No real funds move.",
    },
    businessOs: {
      name: "Business OS",
      testPrice: "$349/mo",
      description: "Find missed follow-ups, keep jobs moving, and see which changes helped your business.",
      scope: "Includes all 7 Business OS modules. Start with records you already use. No wallet required.",
    },
  },
  bundle: {
    discountPercent: 10,
    note: "Save 10% on the combined test subscription price when you choose all three. Each product can be selected on its own.",
  },
  businessOs: {
    tagline: "Find My Problems · Solve My Problems · Improve My Business",
    onboarding: {
      title: "Start with the work you already track.",
      description: "Try sample records or add a CSV of leads, jobs, or invoices you have permission to use. Review what needs attention and pick one issue to work on.",
    },
    modules: {
      OS1: { name: "Spot missed work", stage: "Find My Problems", summary: "Catch leads that need a follow-up, overdue tasks, unassigned jobs, and invoices that need attention." },
      OS2: { name: "Compare decisions", stage: "Solve My Problems", summary: "See how changes to staffing, prices, capacity, or follow-up could affect your business." },
      OS3: { name: "Build a simple tracker", stage: "Solve My Problems", summary: "Describe a tracker for work such as estimates. Preview and approve it before publishing it to your team." },
      OS4: { name: "Plan for absences", stage: "Improve My Business", summary: "Write down who owns each handoff, name a backup, and see where work could stall if someone is out." },
      OS5: { name: "Coordinate a shared job", stage: "Solve My Problems", summary: "Keep customers and contractors aligned on milestones while controlling what each partner can see." },
      OS6: { name: "Compare group buying offers", stage: "Improve My Business", summary: "Review offers available to your business and choose whether to join. Your pricing and commitments stay private to your business and authorized parties." },
      OS7: { name: "Check what worked", stage: "Improve My Business", summary: "Review receipts for completed work, see which results still need confirmation, and follow up on problems." },
    },
  },
  states: {
    empty: {
      title: "Nothing to show yet",
      description: "Records will appear here once they are added.",
      action: { kind: "add_first_record", label: "Add a record" },
    },
    loading: {
      title: "Loading records",
      description: "Checking for the latest available information.",
      action: null,
    },
    denied: {
      title: "Access required",
      description: "Your current workspace permissions do not allow this view.",
      action: { kind: "request_access", label: "Request access" },
    },
    unverified: {
      title: "Result not verified",
      description: "An update was acknowledged. Independent evidence is still missing.",
      action: { kind: "view_evidence", label: "View available evidence" },
    },
  },
  statusLabels: {
    verified: "Verified",
    acknowledged_unverified: "Acknowledged, unverified",
    pending: "Pending",
    denied: "Denied",
    failed: "Failed",
  },
} as const satisfies SiteCopy;
