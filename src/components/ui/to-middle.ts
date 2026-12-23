/** In a strip that runs over its edge: whoever presses the last one in sight then sees the next ones, too. */
export const toMiddle = (one: HTMLElement): void => one.scrollIntoView({ block: "nearest", inline: "center" });
