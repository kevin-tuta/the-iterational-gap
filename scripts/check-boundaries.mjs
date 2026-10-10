#!/usr/bin/env node
// Enforces the module boundaries in boundaries.json. Fails (exit 1) on any violation.
//
//  1. A package may import only the workspace packages and external modules it is allowed.
//  2. Relative imports may not escape their package.
//  3. Packages never import apps; apps never import each other.
//  4. Inside core, features never import another feature (they talk through events).
//  5. No `any` in shared code (packages/*), tests included.
//  6. package.json dependencies match what the package is allowed to use.
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, resolve, dirname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const cfg = JSON.parse(readFileSync(join(root, "boundaries.json"), "utf8"));
const errors = [];
const rel = (p) => relative(root, p).split(sep).join("/");

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist" || name.startsWith(".")) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|mts)$/.test(name) && !name.endsWith(".d.ts")) out.push(full);
  }
  return out;
}

function importsOf(file) {
  const src = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const found = [];
  let hasAny = [];
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      found.push(node.moduleSpecifier.text);
    } else if (ts.isCallExpression(node) && node.arguments.length === 1 && ts.isStringLiteral(node.arguments[0])) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === "require")) {
        found.push(node.arguments[0].text);
      }
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
      found.push(node.argument.literal.text);
    }
    if (node.kind === ts.SyntaxKind.AnyKeyword) {
      const { line } = src.getLineAndCharacterOfPosition(node.getStart());
      hasAny.push(line + 1);
    }
    ts.forEachChild(node, visit);
  };
  visit(src);
  return { imports: found, anyLines: hasAny };
}

const pkgByDir = Object.entries(cfg.packages).map(([name, p]) => ({ name, ...p, abs: join(root, p.dir) }));
const bare = (spec) => (spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0]);
const featuresDir = join(root, cfg.coreFeatures.featuresDir);
const libDir = join(root, cfg.coreFeatures.libDir);
const sharedDir = join(root, cfg.coreFeatures.sharedDir);
const NODE_BUILTINS_FOR_TESTS = new Set(["vitest", "node:fs", "node:path", "node:url"]);

let files = 0;
for (const pkg of pkgByDir) {
  if (!existsSync(pkg.abs)) continue;
  const allowedWs = new Set(pkg.workspace);
  const allowedExt = new Set(pkg.external);
  for (const file of walk(join(pkg.abs, "src")).concat(walk(join(pkg.abs, "test")))) {
    files++;
    const isTest = /\.test\.tsx?$/.test(file) || file.includes(`${sep}test${sep}`);
    const { imports, anyLines } = importsOf(file);
    if (cfg.noAnyIn.some((d) => rel(file).startsWith(d + "/")) && anyLines.length) {
      errors.push(`${rel(file)}:${anyLines.join(",")}: \`any\` is not allowed in shared code`);
    }
    for (const spec of imports) {
      if (spec.startsWith(".")) {
        const target = resolve(dirname(file), spec);
        if (!target.startsWith(pkg.abs + sep)) {
          errors.push(`${rel(file)}: relative import "${spec}" escapes ${pkg.name}`);
          continue;
        }
        // Core feature isolation.
        if (file.startsWith(featuresDir + sep)) {
          const ownFeature = rel(file).slice(rel(featuresDir).length + 1).split("/")[0];
          if (target.startsWith(featuresDir + sep)) {
            const targetFeature = rel(target).slice(rel(featuresDir).length + 1).split("/")[0];
            if (targetFeature !== ownFeature) errors.push(`${rel(file)}: feature "${ownFeature}" imports feature "${targetFeature}"; use events instead`);
          } else if (!target.startsWith(libDir + sep) && !target.startsWith(sharedDir + sep)) {
            errors.push(`${rel(file)}: features may import only lib/ and shared/ (got "${spec}")`);
          }
        }
        if (file.startsWith(libDir + sep) && target.startsWith(featuresDir + sep)) {
          errors.push(`${rel(file)}: lib/ may not import features/`);
        }
        if (file.startsWith(sharedDir + sep) && !target.startsWith(sharedDir + sep)) {
          errors.push(`${rel(file)}: shared/ may import only shared/`);
        }
        continue;
      }
      const b = bare(spec);
      if (b.startsWith("@dtg/")) {
        if (b === pkg.name) errors.push(`${rel(file)}: package imports itself by name`);
        else if (!allowedWs.has(b)) errors.push(`${rel(file)}: ${pkg.name} may not import ${b}`);
        continue;
      }
      if (spec.startsWith("cloudflare:") && !allowedExt.has(spec)) {
        errors.push(`${rel(file)}: Cloudflare APIs are only allowed in apps/server (got "${spec}")`);
        continue;
      }
      if (isTest && NODE_BUILTINS_FOR_TESTS.has(spec)) continue;
      if (!allowedExt.has(spec) && !allowedExt.has(b)) {
        errors.push(`${rel(file)}: ${pkg.name} may not import external module "${spec}"`);
      }
    }
  }

  // package.json dependencies must stay inside the allowed set.
  const pj = join(pkg.abs, "package.json");
  if (existsSync(pj)) {
    const deps = Object.keys(JSON.parse(readFileSync(pj, "utf8")).dependencies ?? {});
    for (const d of deps) {
      if (d.startsWith("@dtg/") ? !allowedWs.has(d) : !allowedExt.has(d) && ![...allowedExt].some((e) => bare(e) === d)) {
        errors.push(`${rel(pj)}: dependency "${d}" is not allowed for ${pkg.name}`);
      }
    }
  }
}

if (errors.length) {
  console.error(`Boundary check failed (${errors.length}):\n  ` + errors.join("\n  "));
  process.exit(1);
}
console.log(`Boundary check passed: ${files} files, ${pkgByDir.filter((p) => existsSync(p.abs)).length} packages.`);
