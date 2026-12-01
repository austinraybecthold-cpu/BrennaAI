import type { Config } from "tailwindcss";

const color = (token: string): string => `rgb(var(--${token}) / <alpha-value>)`;

const status = (token: string) => ({
  DEFAULT: color(`status-${token}-ink`),
  surface: color(`status-${token}-bg`),
  border: color(`status-${token}-border`),
});

const config = {
  darkMode: ["selector", '[data-theme="dark"]'],
  content: {
    relative: true,
    files: ["./src/**/*.{js,ts,jsx,tsx,mdx}", "./app/**/*.{js,ts,jsx,tsx,mdx}"],
  },
  theme: {
    extend: {
      borderWidth: { hairline: "var(--border-hairline)" },
      colors: {
        canvas: color("color-canvas"),
        surface: color("color-surface"),
        raised: color("color-raised"),
        ink: color("color-ink"),
        muted: color("color-muted"),
        line: color("color-line"),
        control: color("color-control-border"),
        focus: color("color-focus"),
        "accent-emerald": color("color-emerald"),
        "accent-champagne": color("color-champagne"),
        verified: status("verified"),
        "acknowledged-unverified": status("acknowledged-unverified"),
        pending: status("pending"),
        denied: status("denied"),
        failed: status("failed"),
      },
      fontFamily: {
        sans: ["var(--font-sans)"],
        mono: ["var(--font-mono)"],
      },
      fontSize: {
        "type-xs": ["var(--font-size-xs)", "var(--line-height-xs)"],
        "type-sm": ["var(--font-size-sm)", "var(--line-height-sm)"],
        body: ["var(--font-size-body)", "var(--line-height-body)"],
        title: ["var(--font-size-title)", "var(--line-height-title)"],
        display: ["var(--font-size-display)", "var(--line-height-display)"],
      },
    },
  },
} satisfies Config;

export default config;
