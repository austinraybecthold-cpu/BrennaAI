import type { ReactNode } from "react";

const products = {
  market: { name: "Market Intelligence", path: "/market" },
  treasury: { name: "Business Treasury", path: "/treasury" },
  business_os: { name: "Business OS", path: "/business-os" },
} as const;

type Product = keyof typeof products;

type ProductShellProps = {
  entitledProducts: readonly Product[];
  activeProduct?: Product;
  children: ReactNode;
};

export function ProductShell({
  entitledProducts,
  activeProduct,
  children,
}: ProductShellProps) {
  return (
    <div className="product-shell">
      <a className="skip-link" href="#product-content">Skip to content</a>
      <header className="shell-header">
        <a href="/app" className="wordmark">BrennaAI</a>
        <nav aria-label="Products">
          {entitledProducts.map((key) => (
            <a
              key={key}
              href={products[key].path}
              aria-current={activeProduct === key ? "page" : undefined}
            >
              {products[key].name}
            </a>
          ))}
        </nav>
      </header>
      <main id="product-content" tabIndex={-1}>{children}</main>
    </div>
  );
}
