type Translation = {
	summary: string;
	changes: { title: string; description: string }[];
};

// Failed validation can still leave individual translations worth previewing.
function available(value: any): value is Translation {
	const text = (s: unknown) => typeof s === "string" && s.trim().length > 0;
	return (
		text(value?.summary) &&
		Array.isArray(value.changes) &&
		value.changes.length > 0 &&
		value.changes.every(
			(change: any) => text(change?.title) && text(change?.description),
		)
	);
}

function plain(text: string) {
	return text
		.trim()
		.replace(/\s+/g, " ")
		.replace(/[\\`*_{}[\]()<>#+!|~&@-]/g, "\\$&");
}

export function announcementPreview(raw: string, config: string) {
	if (!raw.trim()) return "";
	const heading = "\n\n### Localized release notes";
	let locales, languages;
	try {
		locales = JSON.parse(raw)?.locales;
		languages = JSON.parse(config)?.locales;
	} catch {
		return (
			heading +
			"\n\nPreview unavailable. Check the release JSON and configuration."
		);
	}
	if (
		!Array.isArray(languages) ||
		!languages.every((code) => typeof code === "string")
	)
		return heading + "\n\nPreview unavailable. Check the configured languages.";

	const checklist = languages.map(
		(code) =>
			`- [${available(locales?.[code]) ? "x" : " "}] ${plain(code.toUpperCase())}`,
	);
	const en = locales?.en;
	const preview = available(en)
		? [
				plain(en.summary),
				...en.changes.map(
					(change) =>
						`**${plain(change.title)}**  \n${plain(change.description)}`,
				),
			].join("\n\n")
		: "English release notes unavailable.";
	return [heading, checklist.join("\n"), "#### English preview", preview].join(
		"\n\n",
	);
}
