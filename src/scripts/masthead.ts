// The breeze in the masthead's flowers, and the rain, which come by as the page
// loads, come back when any of the masthead is pointed at. They always finish,
// so nothing jumps when the pointer leaves, and they still end within five
// seconds (WCAG 2.2.2). With reduced motion there are none.

const masthead = document.querySelector('.masthead');
const animations = (masthead?.getAnimations({ subtree: true }) ?? []).filter(
	(animation) => animation instanceof CSSAnimation,
);

masthead?.addEventListener('pointerenter', () => {
	if (animations.some(({ playState }) => playState === 'running')) return;
	for (const animation of animations) {
		// One that was cancelled is for the other colour scheme.
		if (animation.playState === 'finished') animation.play();
	}
});
