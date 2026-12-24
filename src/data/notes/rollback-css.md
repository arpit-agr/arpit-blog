---
pubDate: '2026-02-25T10:10:00+05:30'
updatedDate: '2026-12-10T15:59:45+05:30'
tags:
  - 'css'
  - 'cascade'
  - 'inheritance'
syndication:
  bluesky: 'https://bsky.app/profile/arpit.codes/post/3mfnvhemi4s2n'
---

I keep forgetting how each of the following CSS values rolls back a declaration to a different point in the cascade. It was about time I jotted it down for my future self before it slips my mind again for the 1000th time.

<dl class="flow">
	<div>
		<dt>
			<a href="https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/initial">
				<code>initial</code>
			</a>
		</dt>
		<dd>Applies the initial value as defined in the CSS spec</dd>
	</div>
	<div>
		<dt>
			<a href="https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/inherit">
				<code>inherit</code>
			</a>
		</dt>
		<dd>Takes the parent element's computed value</dd>
	</div>
	<div>
		<dt>
			<a href="https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/unset">
				<code>unset</code>
			</a>
		</dt>
		<dd>Inherits or falls back to the initial value</dd>
	</div>
	<div>
		<dt>
			<a href="https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/revert">
				<code>revert</code>
			</a>
		</dt>
		<dd>Rolls back to the value in the previous origin (usually the <abbr title="user agent">UA</abbr>'s)</dd>
	</div>
	<div>
		<dt>
			<a href="https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/revert-layer">
				<code>revert-layer</code>
			</a>
		</dt>
		<dd>Rolls back to the value in a previous cascade layer</dd>
	</div>
</dl>
