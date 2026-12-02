/** @type {import('next').NextConfig} */
const nextConfig = {
  // Fonts are read from disk by the render route, so ship them with the function.
  outputFileTracingIncludes: { "/api/render/[id]": ["./assets/fonts/**"] },
  serverExternalPackages: ["exceljs"],
};
export default nextConfig;
