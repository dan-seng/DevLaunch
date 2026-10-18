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
 * Public product identity. Repository URLs, package names, and storage keys are
 * maintained separately and are not derived from this display name.
 */
export const brand: BrandConfig = {
  productName: "Reporbit",
  shortName: "Reporbit",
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
