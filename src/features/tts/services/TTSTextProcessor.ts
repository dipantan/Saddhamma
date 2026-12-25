/**
 * Configurable Pāli pronunciation overrides applied ONLY to TTS synthesis input.
 * Display text shown in the Sutta reader is NEVER modified.
 *
 * Values are intentionally conservative phonetic respellings to test with
 * Kokoro English voices (bf_emma / bm_george) and refine over time.
 */
export const DEFAULT_PALI_PRONUNCIATION_DICT: Readonly<Record<string, string>> = {
  Nibbāna: "nib-bah-na",
  nibbāna: "nib-bah-na",
  Saṅgha: "sang-ha",
  saṅgha: "sang-ha",
  Sāriputta: "sah-ri-put-ta",
  Mahāmoggallāna: "ma-hah-mog-gal-lah-na",
  Anattā: "a-nat-tah",
  anattā: "a-nat-tah",
  Dhamma: "dhum-ma",
  dhamma: "dhum-ma",
  Satipaṭṭhāna: "sa-ti-pat-thah-na",
  Bhikkhu: "bhik-koo",
  bhikkhu: "bhik-koo",
  bhikkhus: "bhik-koos",
  Jhāna: "jhah-na",
  jhāna: "jhah-na",
  Samādhi: "sa-mah-dhi",
  samādhi: "sa-mah-dhi",
  Paññā: "pan-yah",
  paññā: "pan-yah",
  Sīla: "see-la",
  sīla: "see-la",
  Uposatha: "oo-po-sa-tha",
  Tathāgata: "ta-thah-ga-ta",
  Arahant: "a-ra-hant",
  arahant: "a-ra-hant",
};

/**
 * Strips HTML markup and normalizes whitespace without altering punctuation boundaries.
 */
export function cleanForSpeech(rawText: string): string {
  return rawText
    .replace(/<[^>]*>?/gm, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\[\s*\d+\s*\]/g, "") // strip inline footnote refs like [1]
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Prepares a sutta paragraph for neural TTS synthesis.
 * Never mutates the original string passed in.
 */
export function prepareTextForTTS(
  displayText: string,
  dictionary: Readonly<Record<string, string>> = DEFAULT_PALI_PRONUNCIATION_DICT
): string {
  let processed = cleanForSpeech(displayText);
  if (!processed) return "";

  const entries = Object.entries(dictionary);
  for (const [term, replacement] of entries) {
    if (!processed.includes(term)) continue;
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`(?<![\\p{L}])${escaped}(?![\\p{L}])`, "gu");
    processed = processed.replace(pattern, replacement);
  }

  return processed;
}
