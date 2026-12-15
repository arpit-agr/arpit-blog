/**
 * The house-rule checks as pure functions over source text, so the lints in
 * code.test.ts run them on the repo and rules.test.ts pins what each one
 * catches and what it deliberately lets through.
 */

const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/**
 * Statements in an .astro frontmatter that are out of order. The order:
 * type imports → imports → Props (and getStaticPaths) → Astro.props /
 * Astro.params → everything else.
 */
export function frontmatterOrderViolations(frontmatter: string): string[] {
	const rank = (statement: string) =>
		/^import type\b/.test(statement)
			? 1
			: /^import\b/.test(statement)
				? 2
				: /^(export )?(interface|type) Props\b/.test(statement) ||
					  /^export (async function|const) getStaticPaths\b/.test(statement)
					? 3
					: /=\s*Astro\.(props|params)\b/.test(statement)
						? 4
						: 5;
	// Top-level statements: a line at column 0 starts one, indented lines
	// and closing brackets continue it. Comments don't count.
	const statements: string[] = [];
	for (const line of frontmatter.split('\n')) {
		if (!line.trim() || /^\s*(\/\/|\/\*|\*)/.test(line)) continue;
		if (/^[\s})\]]/.test(line) && statements.length)
			statements[statements.length - 1] += '\n' + line;
		else statements.push(line);
	}
	const bad: string[] = [];
	let highest = 0;
	for (const statement of statements) {
		const r = rank(statement);
		if (r < highest) bad.push(statement.split('\n')[0].slice(0, 50));
		highest = Math.max(highest, r);
	}
	return bad;
}

/**
 * Rules in a block stylesheet that build a .cluster, .repel or .stack by
 * hand: display: flex with gap or flex-wrap. Grid, inline-flex, flex
 * without gap or wrap, and sibling margins are left alone, because blocks
 * use them on purpose (subgrid lists, an avatar beside a name, the source
 * bar). rules.test.ts lists those gaps.
 */
export function handWrittenLayouts(css: string): string[] {
	// Each rule's own declarations, with any rules nested inside it left out.
	const bodies: string[] = [];
	const open: string[] = [];
	for (const ch of withoutComments(css)) {
		if (ch === '{') open.push('');
		else if (ch === '}') bodies.push(open.pop() ?? '');
		else if (open.length) open[open.length - 1] += ch;
	}
	return bodies
		.filter(
			(body) =>
				/(^|[;\s{])display:\s*flex\b/.test(body) &&
				/(^|[;\s{])(gap|row-gap|column-gap|flex-wrap):/.test(body),
		)
		.map((body) => body.replace(/\s+/g, ' ').trim().slice(0, 80));
}

/** Custom properties a stylesheet defines, ignoring commented-out ones. */
export function definedTokens(css: string): Set<string> {
	return new Set(
		[...withoutComments(css).matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]),
	);
}

/** Tokens in the baseline that the theme no longer defines. */
export function removedTokens(
	baseline: readonly string[],
	defined: ReadonlySet<string>,
): string[] {
	return baseline.filter((token) => !defined.has(token));
}
