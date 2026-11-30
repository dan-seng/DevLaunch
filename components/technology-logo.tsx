"use client";

import { useState } from "react";
import Image from "next/image";
import { useTheme } from "./theme-provider";

const technologyIcons: Record<string, string> = {
  "Next.js": "nextdotjs",
  React: "react",
  Nuxt: "nuxtdotjs",
  Remix: "remix",
  Gatsby: "gatsby",
  Vite: "vite",
  Angular: "angular",
  Vue: "vuedotjs",
  Svelte: "svelte",
  Express: "express",
  NestJS: "nestjs",
  Fastify: "fastify",
  Flask: "flask",
  Django: "django",
  "Spring Boot": "springboot",
  "PostgreSQL": "postgresql",
  "MongoDB / Mongoose": "mongodb",
  Prisma: "prisma",
  TypeORM: "typeorm",
  "Drizzle ORM": "drizzle",
  Redis: "redis",
  Docker: "docker",
  "Docker Compose": "docker",
  "GitHub Actions": "githubactions",
  Jenkins: "jenkins",
  Vercel: "vercel",
  Netlify: "netlify",
  TypeScript: "typescript",
  JavaScript: "javascript",
  JSON: "json",
  Markdown: "markdown",
  Python: "python",
  Java: "openjdk",
  Go: "go",
  Rust: "rust",
  "C++": "cplusplus",
  "C#": "dotnet",
  PHP: "php",
  Ruby: "ruby",
  Swift: "swift",
  Kotlin: "kotlin",
  CSS: "css",
  HTML: "html5",
  Shell: "gnubash",
  "Google Gemini": "googlegemini",
  "Tailwind CSS": "tailwindcss",
  Motion: "framer",
  "React Flow": "reactflow",
  "NextAuth.js": "authjs",
  "Auth.js": "authjs",
  Clerk: "clerk",
  Passport: "passport",
  "SQLAlchemy": "sqlalchemy",
};

const technologyColors: Record<string, string> = {
  React: "61dafb",
  Nuxt: "00dc82",
  Vite: "646cff",
  Angular: "dd0031",
  Vue: "42b883",
  Svelte: "ff3e00",
  Gatsby: "663399",
  NestJS: "e0234e",
  Fastify: "ffffff",
  "Spring Boot": "6db33f",
  PostgreSQL: "4169e1",
  "MongoDB / Mongoose": "47a248",
  Prisma: "5a67d8",
  Redis: "dc382d",
  Docker: "2496ed",
  "GitHub Actions": "2088ff",
  TypeScript: "3178c6",
  JavaScript: "f7df1e",
  Python: "3776ab",
  Java: "ed8b00",
  Go: "00add8",
  Rust: "ffffff",
  "C++": "00599c",
  "C#": "512bd4",
  PHP: "777bb4",
  Ruby: "cc342d",
  Swift: "f05138",
  Kotlin: "7f52ff",
  CSS: "1572b6",
  HTML: "e34f26",
  "Google Gemini": "8e75b2",
};

export function TechnologyLogo({ name, size = 22 }: { name: string; size?: number }) {
  const { theme } = useTheme();
  const [failed, setFailed] = useState(false);
  const slug = technologyIcons[name];
  const monochrome = name === "Next.js" || name === "Markdown" || name === "Vercel";
  const color = technologyColors[name] ?? (monochrome ? (theme === "dark" ? "ffffff" : "111827") : theme === "dark" ? "d1d5db" : "475569");

  return (
    <span className={`flex ${size <= 16 ? "size-7 rounded-lg" : "size-10 rounded-xl"} shrink-0 items-center justify-center border border-outline-variant/60 bg-surface-container-high`}>
      {slug && !failed ? (
        <Image
          src={`https://cdn.simpleicons.org/${slug}/${color}`}
          alt=""
          aria-hidden="true"
          width={size}
          height={size}
          unoptimized
          className="saturate-50"
          onError={() => setFailed(true)}
        />
      ) : (
        <span aria-hidden="true" className="text-xs font-bold text-on-surface-variant">{name.slice(0, 2).toUpperCase()}</span>
      )}
    </span>
  );
}
