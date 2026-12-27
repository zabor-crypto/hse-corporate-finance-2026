import * as t3Pack from "./src/runtime/t3-data";
import * as t4Pack from "./src/runtime/t4-data";
import { curriculumRegistry } from "./src/curriculum";
import { assertRegistryIntegrity } from "./src/curriculum/integrity";
import { contentLinkFindings } from "./src/curriculum/content-integrity";
import * as curriculumContent from "./src/content";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { execFileSync } from "node:child_process";
import { readFileSync, realpathSync, existsSync } from "node:fs";
const pkg = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
);
let commit = "unknown",
  dirty = true,
  sourceKind = "git";
try {
  const projectRoot = realpathSync(new URL(".", import.meta.url));
  const gitRoot = realpathSync(
    execFileSync("git", ["rev-parse", "--show-toplevel"], {
      cwd: projectRoot,
      encoding: "utf8",
    }).trim(),
  );
  if (gitRoot !== projectRoot)
    throw new Error("Unrelated ancestor Git repository");
  commit = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: projectRoot,
    encoding: "utf8",
  }).trim();
  dirty =
    execFileSync(
      "git",
      [
        "status",
        "--porcelain",
        "--untracked-files=all",
        "--",
        "src",
        "public",
        "scripts",
        "tests",
        ".github",
        "package.json",
        "package-lock.json",
        "vite.config.ts",
        "tsconfig.json",
        "playwright.config.ts",
        "playwright.c3-qa.config.ts",
        "playwright.c3-delta-qa.config.ts",
        "index.html",
        "publication-policy.json",
        "THIRD_PARTY_NOTICES.md",
        "LICENSE-CODE",
        "LICENSE-CONTENT",
      ],
      { encoding: "utf8" },
    ).trim().length > 0;
} catch {
  sourceKind = "unknown";
  try {
    const handoff = JSON.parse(
      readFileSync(new URL("./HANDOFF.json", import.meta.url), "utf8"),
    );
    if (/^[0-9a-f]{40}$/.test(handoff.sourceCommit)) {
      commit = handoff.sourceCommit;
      sourceKind = "review-handoff";
    }
  } catch {
    /* Keep unknown; never invent a Git commit. */
  }
}
assertRegistryIntegrity(curriculumRegistry);
const curriculumLinkErrors = contentLinkFindings(
  curriculumContent,
  curriculumRegistry,
);
if (curriculumLinkErrors.length)
  throw new Error(curriculumLinkErrors.join("\n"));
for (const source of curriculumRegistry.sourceVersions)
  if (
    source.visibility === "public" &&
    source.asset &&
    !/^https?:/.test(source.asset) &&
    !existsSync(new URL(source.asset, import.meta.url))
  )
    throw new Error("Missing public source asset: " + source.id);
for(const pack of [t3Pack,t4Pack]){
 assertRegistryIntegrity(pack.registry);
 const errors=contentLinkFindings(pack.content,pack.registry);
 if(errors.length)throw new Error(errors.join("\n"));
 for(const source of pack.registry.sourceVersions)if(source.visibility==='public'&&source.asset&&!/^https?:/.test(source.asset)&&!existsSync(new URL(source.asset,import.meta.url)))throw new Error('Missing module public source asset: '+source.id);
}
const base = "/hse-corporate-finance-2026/";
export default defineConfig({
  plugins: [
    react(),
    {
      name: "candidate-metadata-and-notices",
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "build-info.json",
          source: JSON.stringify({
            version: pkg.version,
            commit,
            dirty,
            base,
            sourceKind,
          }),
        });
        this.emitFile({
          type: "asset",
          fileName: "THIRD_PARTY_NOTICES.txt",
          source:
            ["react", "react-dom", "lucide-react", "katex"]
              .map(
                (name) =>
                  `${name}\n${readFileSync(new URL(`./node_modules/${name}/LICENSE`, import.meta.url), "utf8")}`,
              )
              .join("\n\n") +
            "\n\n" +
            readFileSync(
              new URL("./THIRD_PARTY_NOTICES.md", import.meta.url),
              "utf8",
            ) +
            ["LICENSE-CODE", "LICENSE-CONTENT"]
              .filter((name) =>
                existsSync(new URL(`./${name}`, import.meta.url)),
              )
              .map(
                (name) =>
                  `\n\n${name}\n${readFileSync(new URL(`./${name}`, import.meta.url), "utf8")}`,
              )
              .join(""),
        });
      },
    },
  ],
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __COMMIT_SHA__: JSON.stringify(commit),
    __BUILD_DIRTY__: JSON.stringify(dirty),
    __BUILD_SOURCE_KIND__: JSON.stringify(sourceKind),
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: { react: ["react", "react-dom"], math: ["katex"] },
      },
    },
  },
  test: {
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/unit/**/*.test.ts"],
  },
});
