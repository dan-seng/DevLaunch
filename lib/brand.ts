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
  productName: "NEPTUNE",
  shortName: "Neptune",
  tagline: "Understand any codebase. Visually.",
  secondaryTagline: "Your codebase, in perspective.",
  description:
    "Developer platform for GitHub repository analysis, project comparison, developer leaderboards, and shareable GitHub profile ranking cards.",
  canonicalUrl: "https://devlaunch.dev",
  featureLabel: "Architecture Map",
  social: {
    github: "https://github.com/dan-seng/DevLaunch",
  },
};
