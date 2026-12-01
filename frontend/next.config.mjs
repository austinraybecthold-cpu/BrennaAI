/** @type {import('next').NextConfig} */
const isDemoStatic = process.env.NEXT_PUBLIC_DEMO_STATIC === "true";

const nextConfig = {
  ...(isDemoStatic ? { output: "export" } : {}),
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
