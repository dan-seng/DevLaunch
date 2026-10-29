export interface BrandConfig {
  productName: string;
  shortName: string;
  tagline: string;
  secondaryTagline: string;
  description: string;
  canonicalUrl: string;
  featureLabel: string;
  social: {
    github: string;
  };
}

/**
 * Centralized brand configuration.
 *
 * NOTE per project governance: DevLaunch remains the active public product name.
 * Any candidate names (such as Reporbit) remain strictly provisional and must not
 * be exposed as default public branding, SEO metadata, or package names without clearance.
 */
export const brand: BrandConfig = {
  productName: "DevLaunch",
  shortName: "DevLaunch",
  tagline: "Understand any codebase. Visually.",
  secondaryTagline: "Your codebase, in perspective.",
  description:
    "Codebase intelligence platform with interactive architecture mapping, deep structure exploration, and grounded AI analysis.",
  canonicalUrl: "https://devlaunch.dev",
  featureLabel: "Architecture Map",
  social: {
    github: "https://github.com/dan-seng/DevLaunch",
  },
};
