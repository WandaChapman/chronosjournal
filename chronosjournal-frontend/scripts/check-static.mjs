import * as fs from "fs";
import * as path from "path";

const errors = [];

function checkFile(filePath, content) {
  const filename = path.basename(filePath);
  const dir = path.dirname(filePath);

  // Check for SSR/ISR/Edge functions
  const ssrPatterns = [
    /getServerSideProps/,
    /getStaticProps/,
    /getInitialProps/,
    /server\s+only/,
    /next\/headers/,
    /cookies\(\)/,
    /"dynamic":\s*["']force-dynamic["']/,
  ];

  ssrPatterns.forEach((pattern) => {
    if (pattern.test(content)) {
      errors.push(`❌ ${filePath}: Contains SSR/ISR pattern: ${pattern}`);
    }
  });

  // Check for API routes
  if (dir.includes("/api") || dir.includes("\\api")) {
    errors.push(`❌ ${filePath}: API Route detected (not allowed for static export)`);
  }

  // Check for dynamic routes without generateStaticParams
  const isDynamicRoute = /\[.*\]/.test(dir);
  if (isDynamicRoute) {
    const hasGenerateStaticParams = /generateStaticParams/.test(content);
    if (!hasGenerateStaticParams) {
      errors.push(
        `❌ ${filePath}: Dynamic route detected but no generateStaticParams found`
      );
    }
  }

  // Check for server-only imports
  if (content.includes("server-only")) {
    errors.push(`❌ ${filePath}: Imports 'server-only' (not allowed)`);
  }
}

function walkDir(dir) {
  const files = fs.readdirSync(dir);

  for (const file of files) {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);

    if (stat.isDirectory()) {
      // Skip node_modules, .next, out, etc.
      if (
        !file.startsWith(".") &&
        file !== "node_modules" &&
        file !== ".next" &&
        file !== "out"
      ) {
        walkDir(filePath);
      }
    } else if (
      file.endsWith(".tsx") ||
      file.endsWith(".ts") ||
      file.endsWith(".jsx") ||
      file.endsWith(".js")
    ) {
      const content = fs.readFileSync(filePath, "utf-8");
      checkFile(filePath, content);
    }
  }
}

// Start checking from app directory
const appDir = path.resolve("./app");
if (fs.existsSync(appDir)) {
  walkDir(appDir);
}

// Check pages directory if exists
const pagesDir = path.resolve("./pages");
if (fs.existsSync(pagesDir)) {
  walkDir(pagesDir);
}

// Check next.config.ts
const configPath = path.resolve("./next.config.ts");
if (fs.existsSync(configPath)) {
  const configContent = fs.readFileSync(configPath, "utf-8");
  if (!configContent.includes("output: 'export'")) {
    errors.push(
      "❌ next.config.ts: Missing 'output: \\'export\\'' (required for static export)"
    );
  }
  if (!configContent.includes("images:") || !configContent.includes("unoptimized: true")) {
    errors.push(
      "❌ next.config.ts: Missing 'images: { unoptimized: true }' (required for static export)"
    );
  }
  if (!configContent.includes("trailingSlash: true")) {
    errors.push(
      "❌ next.config.ts: Missing 'trailingSlash: true' (recommended for static export)"
    );
  }
}

// Report results
if (errors.length > 0) {
  console.error("\n❌ Static export validation failed:\n");
  errors.forEach((error) => console.error(`  ${error}`));
  console.error("\n");
  process.exit(1);
} else {
  console.log("✅ Static export validation passed!");
}
