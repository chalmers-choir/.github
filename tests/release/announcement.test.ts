import { expect, test } from "bun:test";
import { announcementPreview } from "../../scripts/release/announcement";

const config = JSON.stringify({ locales: ["sv", "en", "de"] });
const en = {
	summary: "New receipts",
	changes: [
		{ title: "Upload photos", description: "Select multiple images." },
		{ title: "Reorder", description: "Drag an image." },
	],
};

test("lists configured languages and previews only English in order", () => {
	const raw = JSON.stringify({
		locales: { en, sv: { ...en, summary: "Kvitton" } },
	});
	const preview = announcementPreview(raw, config);
	expect(preview).toContain("- [x] SV\n- [x] EN\n- [ ] DE");
	expect(preview).toContain(
		"#### English preview\n\nNew receipts\n\n**Upload photos**  \nSelect multiple images.\n\n**Reorder**  \nDrag an image.",
	);
	expect(preview).not.toContain("Kvitton");
});

test("incomplete English stays unchecked without falling back to Swedish", () => {
	const raw = JSON.stringify({
		locales: { sv: en, en: { summary: "Incomplete" } },
	});
	const preview = announcementPreview(raw, config);
	expect(preview).toContain("- [ ] EN");
	expect(preview).toContain("English release notes unavailable");
	expect(preview).not.toContain(en.summary);
});

test("skipped and malformed announcements never dump raw content", () => {
	expect(announcementPreview("", config)).toBe("");
	expect(announcementPreview("{invalid", config)).toContain(
		"Preview unavailable",
	);
});
