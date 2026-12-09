/**
 * Static offline canonical practice data:
 * - Daily Chants & Paritta (Vandanā)
 * - Guided Contemplations (Brahmavihāra, Five Reflections, Anussati, Ānāpānasati)
 * - Core Dhamma Frameworks (Mātikā) with linked Sutta UIDs
 * - Offline Pāli Term Glossary
 */

export interface ChantItem {
  id: string;
  title: string;
  paliTitle: string;
  category: "Vandanā" | "Precepts" | "Paritta" | "Dedication";
  description: string;
  suttaUid?: string;
  source?: string;
  verses: {
    pali: string;
    english: string;
  }[];
}

export interface ContemplationItem {
  id: string;
  title: string;
  paliTitle: string;
  suttaUid?: string;
  suttaRef?: string;
  intro: string;
  prompts: {
    heading: string;
    pali?: string;
    text: string;
  }[];
}

export interface DhammaFramework {
  id: string;
  title: string;
  paliTitle: string;
  suttaUid: string;
  suttaRef: string;
  summary: string;
  points: {
    label: string;
    pali?: string;
    detail: string;
  }[];
}

export interface PaliTerm {
  term: string;
  meaning: string;
  detail: string;
  suttaUid?: string;
  suttaRef?: string;
}

export interface StudyPath {
  id: string;
  title: string;
  description: string;
  suttas: {
    uid: string;
    ref: string;
    title: string;
  }[];
}

export const CHANTS: ChantItem[] = [
  {
    id: "namakkara",
    title: "Homage to the Triple Gem",
    paliTitle: "Vandana & Tisarana",
    category: "Vandanā",
    description: "Traditional opening homage and going for refuge to the Buddha, Dhamma, and Saṅgha.",
    verses: [
      {
        pali: "Namo tassa bhagavato arahato sammāsambuddhassa. (×3)",
        english: "Homage to the Blessed One, the Worthy One, the Fully Awakened One. (×3)",
      },
      {
        pali: "Buddhaṃ saraṇaṃ gacchāmi.\nDhammaṃ saraṇaṃ gacchāmi.\nSaṅghaṃ saraṇaṃ gacchāmi.",
        english: "I go to the Buddha for refuge.\nI go to the Dhamma for refuge.\nI go to the Saṅgha for refuge.",
      },
      {
        pali: "Dutiyampi Buddhaṃ saraṇaṃ gacchāmi...\nTatiyampi Buddhaṃ saraṇaṃ gacchāmi...",
        english: "For a second time I go for refuge...\nFor a third time I go for refuge...",
      },
    ],
  },
  {
    id: "pancasila",
    title: "The Five Precepts (Lay Practice)",
    paliTitle: "Pañcasīla",
    category: "Precepts",
    description: "The five ethical training rules for daily lay life (including refraining from sexual misconduct, kāmesu micchācāra).",
    verses: [
      {
        pali: "1. Pāṇātipātā veramaṇī sikkhāpadaṃ samādiyāmi.",
        english: "I undertake the training rule to refrain from taking life.",
      },
      {
        pali: "2. Adinnādānā veramaṇī sikkhāpadaṃ samādiyāmi.",
        english: "I undertake the training rule to refrain from taking what is not given.",
      },
      {
        pali: "3. Kāmesu micchācārā veramaṇī sikkhāpadaṃ samādiyāmi.",
        english: "I undertake the training rule to refrain from sexual misconduct.",
      },
      {
        pali: "4. Musāvādā veramaṇī sikkhāpadaṃ samādiyāmi.",
        english: "I undertake the training rule to refrain from false speech.",
      },
      {
        pali: "5. Surāmerayamajjapamādaṭṭhānā veramaṇī sikkhāpadaṃ samādiyāmi.",
        english: "I undertake the training rule to refrain from fermented and distilled intoxicants that cause heedlessness.",
      },
    ],
  },
  {
    id: "atthasila",
    title: "The Eight Precepts (Uposatha Observance)",
    paliTitle: "Aṭṭhasīla",
    category: "Precepts",
    description: "Observed by lay followers on Uposatha lunar days, temporarily adopting celibacy (abrahmacariya) and evening fasting.",
    verses: [
      {
        pali: "1–2. Pāṇātipātā & Adinnādānā veramaṇī sikkhāpadaṃ samādiyāmi.",
        english: "I undertake to refrain from taking life and taking what is not given.",
      },
      {
        pali: "3. Abrahmacariyā veramaṇī sikkhāpadaṃ samādiyāmi.",
        english: "I undertake the training rule to refrain from unchastity (observing celibacy for the day).",
      },
      {
        pali: "4–5. Musāvādā & Surāmerayamajjapamādaṭṭhānā veramaṇī sikkhāpadaṃ samādiyāmi.",
        english: "I undertake to refrain from false speech and from intoxicants that cause heedlessness.",
      },
      {
        pali: "6. Vikālabhojanā veramaṇī sikkhāpadaṃ samādiyāmi.",
        english: "I undertake the training rule to refrain from eating at the wrong time (after solar noon).",
      },
      {
        pali: "7. Naccagītavāditavisūkadassanā mālāgandhavilepanadhāraṇamaṇḍanavibhūsanaṭṭhānā veramaṇī sikkhāpadaṃ samādiyāmi.",
        english: "I undertake to refrain from dancing, singing, music, shows, garlands, scents, and adornments.",
      },
      {
        pali: "8. Uccāsayanamahāsayanā veramaṇī sikkhāpadaṃ samādiyāmi.",
        english: "I undertake the training rule to refrain from high and luxurious beds.",
      },
    ],
  },
  {
    id: "karaniya-metta",
    title: "Hymn of Universal Goodwill",
    paliTitle: "Karaṇīya Mettā Sutta",
    category: "Paritta",
    suttaUid: "snp1.8",
    source: "Sutta Nipāta 1.8 (SuttaCentral)",
    description: "Classic discourse on cultivating boundless goodwill toward all living beings.",
    verses: [
      {
        pali: "Karaṇīyamatthakusalena, yanta santaṃ padaṃ abhisamecca;\nSakko ujū ca suhujū ca, suvaco cassa mudu anatimānī.",
        english: "This is what should be done by one skilled in goodness who wishes to attain the state of peace:\nLet them be capable, upright, and straightforward; easy to speak to, gentle, and not proud.",
      },
      {
        pali: "Sukhino vā khemino hontu, sabbasattā bhavantu sukhitattā.",
        english: "May all beings be happy and secure; may all beings be happy in themselves.",
      },
      {
        pali: "Mātā yathā niyaṃ puttamāyusā ekaputtamanurakkhe;\nEvampi sabbabhūtesu, mānasaṃ bhāvaye aparimāṇaṃ.",
        english: "Just as a mother would protect her only child at the risk of her own life,\neven so let one cultivate a boundless heart toward all beings.",
      },
    ],
  },
  {
    id: "mangala",
    title: "Discourse on Blessings",
    paliTitle: "Maṅgala Sutta",
    category: "Paritta",
    suttaUid: "snp2.4",
    source: "Sutta Nipāta 2.4 (SuttaCentral)",
    description: "Thirty-eight practical blessings leading to inner steadiness and liberation.",
    verses: [
      {
        pali: "Asevanā ca bālānaṃ, paṇḍitānañca sevanā;\nPūjā ca pūjaneyyānaṃ, etaṃ maṅgalamuttamaṃ.",
        english: "Not associating with the foolish, associating with the wise,\nand honoring those worthy of honor—this is the highest blessing.",
      },
      {
        pali: "Khantī ca sovacassatā, samaṇānañca dassanaṃ;\nKālena dhammasākacchā, etaṃ maṅgalamuttamaṃ.",
        english: "Patience, gentleness in speech, seeing renunciants,\nand timely discussions on the Dhamma—this is the highest blessing.",
      },
    ],
  },
  {
    id: "merit-dedication",
    title: "Sharing of Merit & Aspiration",
    paliTitle: "Puññānumodanā",
    category: "Dedication",
    description: "Traditional closing dedication after meditation or sutta study.",
    verses: [
      {
        pali: "Idaṃ me puññaṃ āsavakkhayāvahaṃ hotu.\nIdaṃ me puññaṃ nibbānassa paccayo hotu.\nMama puññabhāgaṃ sabbasattānaṃ bhājemi.",
        english: "May this wholesome deed lead to the ending of the taints.\nMay this wholesome deed be a condition for Nibbāna.\nI share this portion of merit with all living beings.",
      },
      {
        pali: "Sabbe sattā sukhitā hontu.",
        english: "May all beings be well and happy.",
      },
    ],
  },
];

export const CONTEMPLATIONS: ContemplationItem[] = [
  {
    id: "five-reflections",
    title: "Five Subjects for Frequent Recollection",
    paliTitle: "Abhiṇhapaccavekkhitabbaṭṭhāna",
    suttaUid: "an5.57",
    suttaRef: "AN 5.57",
    intro: "To be reflected upon frequently by laypeople and monastics alike to soften intoxication with youth, health, and life.",
    prompts: [
      {
        heading: "1. Aging",
        pali: "Jarādhammomhi, jaraṃ anatīto.",
        text: "I am of the nature to age; I have not gone beyond aging.",
      },
      {
        heading: "2. Illness",
        pali: "Byādhidhammomhi, byādhiṃ anatīto.",
        text: "I am of the nature to fall ill; I have not gone beyond illness.",
      },
      {
        heading: "3. Death",
        pali: "Maraṇadhammomhi, maraṇaṃ anatīto.",
        text: "I am of the nature to die; I have not gone beyond death.",
      },
      {
        heading: "4. Separation",
        pali: "Sabbehi me piyehi manāpehi nānābhāvo vinābhāvo.",
        text: "All that is dear and agreeable to me will change and separate from me.",
      },
      {
        heading: "5. Ownership of Kamma",
        pali: "Kammassakomhi, kammadāyādo, kammayoni, kammabandhu, kammapaṭisaraṇo.",
        text: "I am the owner of my deeds, heir to my deeds, born of my deeds, related to my deeds, and supported by my deeds. Whatever deed I do, for good or for ill, of that I shall be the heir.",
      },
    ],
  },
  {
    id: "brahmaviharas",
    title: "Four Boundless Abodes",
    paliTitle: "Cattāro Brahmavihārā",
    suttaUid: "mn7",
    suttaRef: "MN 7 / AN 10.208",
    intro: "Cultivate a heart free from ill-will and cruelty by pervading all directions with these four qualities.",
    prompts: [
      {
        heading: "Goodwill (Mettā)",
        text: "Wishing all beings—friends, neutral persons, and difficult persons alike—well-being, safety, and ease.",
      },
      {
        heading: "Compassion (Karuṇā)",
        text: "Noticing suffering without turning away, with a tender wish that beings be free from pain and distress.",
      },
      {
        heading: "Appreciative Joy (Muditā)",
        text: "Rejoicing in the wholesome success and happiness of others without envy.",
      },
      {
        heading: "Equanimity (Upekkhā)",
        text: "Resting in steady, unbiased balance—caring deeply while recognizing that beings are heirs to their own actions.",
      },
    ],
  },
  {
    id: "six-recollections",
    title: "Six Recollections",
    paliTitle: "Cha Anussatiyo",
    suttaUid: "an6.10",
    suttaRef: "AN 6.10",
    intro: "Six wholesome contemplations that brighten the mind and settle restlessness.",
    prompts: [
      { heading: "1. Buddhānussati", text: "Recollecting the awakened qualities of the Buddha (Itipi so bhagavā...)." },
      { heading: "2. Dhammānussati", text: "Recollecting the Dhamma: well-expounded, visible here and now, inviting inspection." },
      { heading: "3. Saṅghānussati", text: "Recollecting the noble Saṅgha practicing the straight and true path." },
      { heading: "4. Sīlānussati", text: "Recollecting one's own unbroken, untarnished ethical conduct." },
      { heading: "5. Cāgānussati", text: "Recollecting one's own generosity and delight in giving." },
      { heading: "6. Devatānussati", text: "Recollecting that the same faith, ethics, learning, generosity, and wisdom praised in noble beings are present in oneself." },
    ],
  },
  {
    id: "anapanasati-steps",
    title: "Mindfulness of Breathing (16 Steps)",
    paliTitle: "Ānāpānasati",
    suttaUid: "mn118",
    suttaRef: "MN 118",
    intro: "The four tetrads of breath meditation, unifying body, feelings, mind, and dhammas.",
    prompts: [
      { heading: "Tetrad 1 — Body (Kāya)", text: "1. Long breath  •  2. Short breath  •  3. Experiencing the whole breath body  •  4. Tranquilizing bodily formation." },
      { heading: "Tetrad 2 — Feeling (Vedanā)", text: "5. Experiencing rapture (pīti)  •  6. Experiencing ease (sukha)  •  7. Experiencing mental formation  •  8. Tranquilizing mental formation." },
      { heading: "Tetrad 3 — Mind (Citta)", text: "9. Experiencing the mind  •  10. Gladdening the mind  •  11. Concentrating the mind  •  12. Liberating the mind." },
      { heading: "Tetrad 4 — Phenomena (Dhammā)", text: "13. Contemplating impermanence  •  14. Contemplating fading away  •  15. Contemplating cessation  •  16. Contemplating relinquishment." },
    ],
  },
];

export const DHAMMA_FRAMEWORKS: DhammaFramework[] = [
  {
    id: "four-noble-truths",
    title: "The Four Noble Truths",
    paliTitle: "Cattāri Ariyasaccāni",
    suttaUid: "sn56.11",
    suttaRef: "SN 56.11",
    summary: "The foundational framework taught in the Buddha's first discourse at Benares.",
    points: [
      { label: "1. Suffering", pali: "Dukkha", detail: "Birth, aging, illness, death, sorrow, association with the disliked, separation from the liked, and the five clinging-aggregates—to be fully understood." },
      { label: "2. Origin", pali: "Samudaya", detail: "Craving (taṇhā) for sensual pleasures, existence, and non-existence—to be abandoned." },
      { label: "3. Cessation", pali: "Nirodha", detail: "The complete fading away and relinquishment of that very craving—to be realized." },
      { label: "4. Path", pali: "Magga", detail: "The Noble Eightfold Path—to be developed." },
    ],
  },
  {
    id: "eightfold-path",
    title: "The Noble Eightfold Path",
    paliTitle: "Ariyo Aṭṭhaṅgiko Maggo",
    suttaUid: "sn45.8",
    suttaRef: "SN 45.8",
    summary: "The Middle Way leading to insight, peace, and awakening, grouped into Wisdom, Ethics, and Meditation.",
    points: [
      { label: "Right View", pali: "Sammā diṭṭhi", detail: "Understanding the Four Noble Truths and kamma." },
      { label: "Right Intention", pali: "Sammā saṅkappa", detail: "Renunciation, goodwill, and harmlessness." },
      { label: "Right Speech", pali: "Sammā vācā", detail: "Truthful, harmonious, gentle, and meaningful speech." },
      { label: "Right Action", pali: "Sammā kammanta", detail: "Abstaining from killing, stealing, and sexual misconduct." },
      { label: "Right Livelihood", pali: "Sammā ājīva", detail: "Earning a living ethically without harming beings." },
      { label: "Right Effort", pali: "Sammā vāyāma", detail: "Preventing unwholesome states, abandoning arisen ones, arousing and maintaining wholesome states." },
      { label: "Right Mindfulness", pali: "Sammā sati", detail: "The Four Establishments of Mindfulness (body, feelings, mind, dhammas)." },
      { label: "Right Immersion", pali: "Sammā samādhi", detail: "Collectedness of mind through the four jhānas." },
    ],
  },
  {
    id: "dependent-origination",
    title: "Dependent Origination",
    paliTitle: "Paṭiccasamuppāda",
    suttaUid: "sn12.2",
    suttaRef: "SN 12.2",
    summary: "How suffering arises and ceases through twelve interdependent conditions.",
    points: [
      { label: "Ignorance → Formations → Consciousness", detail: "Avijjā → Saṅkhārā → Viññāṇa" },
      { label: "Name-and-Form → Six Sense Bases → Contact", detail: "Nāmarūpa → Saḷāyatana → Phassa" },
      { label: "Feeling → Craving → Clinging", detail: "Vedanā → Taṇhā → Upādāna" },
      { label: "Existence → Birth → Aging & Death", detail: "Bhava → Jāti → Jarāmaraṇa (the whole mass of suffering)" },
    ],
  },
  {
    id: "five-hindrances",
    title: "The Five Hindrances",
    paliTitle: "Pañca Nīvaraṇāni",
    suttaUid: "sn46.51",
    suttaRef: "SN 46.51",
    summary: "Five mental obstacles that weaken wisdom and cloud stillness, along with their antidotes.",
    points: [
      { label: "Sensual Desire", pali: "Kāmacchanda", detail: "Countered by contemplation of unattractiveness and sense restraint." },
      { label: "Ill-will", pali: "Byāpāda", detail: "Countered by loving-kindness (mettā)." },
      { label: "Dullness & Drowsiness", pali: "Thinamiddha", detail: "Countered by arousing energy, brightness, and posture." },
      { label: "Restlessness & Remorse", pali: "Uddhaccakukkucca", detail: "Countered by tranquility of mind." },
      { label: "Doubt", pali: "Vicikicchā", detail: "Countered by careful attention (yoniso manasikāra) to wholesome and unwholesome qualities." },
    ],
  },
  {
    id: "seven-factors",
    title: "Seven Factors of Awakening",
    paliTitle: "Satta Bojjhaṅgā",
    suttaUid: "sn46.53",
    suttaRef: "SN 46.53",
    summary: "Seven qualities cultivated in meditation that balance energy and calm.",
    points: [
      { label: "1. Mindfulness", pali: "Sati", detail: "Lucid awareness in all postures and activities." },
      { label: "2. Investigation of Dhammas", pali: "Dhammavicaya", detail: "Discernment of wholesome vs. unwholesome states." },
      { label: "3. Energy", pali: "Viriya", detail: "Steady, unflagging effort." },
      { label: "4. Rapture", pali: "Pīti", detail: "Uplifting joy born of seclusion." },
      { label: "5. Tranquility", pali: "Passaddhi", detail: "Calming of body and mind." },
      { label: "6. Immersion", pali: "Samādhi", detail: "Unified, collected stillness." },
      { label: "7. Equanimity", pali: "Upekkhā", detail: "Even-minded, non-reactive poise." },
    ],
  },
];

export const PALI_GLOSSARY: PaliTerm[] = [
  { term: "Anattā", meaning: "Not-self", detail: "All conditioned phenomena and even unconditioned Nibbāna are devoid of an unchanging, independent self.", suttaUid: "sn22.59", suttaRef: "SN 22.59" },
  { term: "Anicca", meaning: "Impermanence", detail: "All conditioned things arise, change, and pass away.", suttaUid: "sn22.59", suttaRef: "SN 22.59" },
  { term: "Appamāda", meaning: "Heedfulness / Diligence", detail: "Watchful care in guarding the mind; called the path to the Deathless.", suttaUid: "dhp21-32", suttaRef: "Dhp 21" },
  { term: "Bojjhaṅga", meaning: "Factor of Awakening", detail: "The seven qualities leading to awakening: mindfulness, investigation, energy, rapture, tranquility, immersion, equanimity.", suttaUid: "sn46.53", suttaRef: "SN 46.53" },
  { term: "Brahmavihāra", meaning: "Sublime / Boundless Abode", detail: "The four immeasurable qualities: goodwill, compassion, appreciative joy, and equanimity.", suttaUid: "mn7", suttaRef: "MN 7" },
  { term: "Dāna", meaning: "Generosity / Giving", detail: "The first step of the Gradual Training; letting go through material and Dhamma gifts." },
  { term: "Dukkha", meaning: "Suffering / Unsatisfactoriness", detail: "The stress and incompleteness inherent in conditioned existence and clinging.", suttaUid: "sn56.11", suttaRef: "SN 56.11" },
  { term: "Hiri-Ottappa", meaning: "Moral Shame & Fear of Wrongdoing", detail: "The two 'bright guardians of the world' protecting ethical conduct.", suttaUid: "an2.1-10", suttaRef: "AN 2.9" },
  { term: "Jhāna", meaning: "Meditative Absorption", detail: "Deep states of unified stillness marked by seclusion from the five hindrances." },
  { term: "Kalyāṇamitta", meaning: "Spiritual Friend", detail: "Admirable companionship on the path; the Buddha called it the whole of the spiritual life.", suttaUid: "sn45.2", suttaRef: "SN 45.2" },
  { term: "Kamma", meaning: "Intentional Action", detail: "Volition (cetanā) expressed through body, speech, and mind, shaping future experience.", suttaUid: "an6.63", suttaRef: "AN 6.63" },
  { term: "Karuṇā", meaning: "Compassion", detail: "The wish for beings to be free from suffering." },
  { term: "Khandha", meaning: "Aggregate", detail: "The five aggregates of clinging: form, feeling, perception, choices, and consciousness.", suttaUid: "sn22.59", suttaRef: "SN 22.59" },
  { term: "Mettā", meaning: "Goodwill / Loving-kindness", detail: "Unconditional friendliness and wish for all beings to be well.", suttaUid: "snp1.8", suttaRef: "Snp 1.8" },
  { term: "Muditā", meaning: "Appreciative Joy", detail: "Delighting in the wholesome success and happiness of others." },
  { term: "Nibbāna", meaning: "Extinguishment / Liberation", detail: "The extinguishing of greed, hatred, and delusion; the unconditioned peace." },
  { term: "Nibbidā", meaning: "Disenchantment", detail: "Clear-sighted sobering up from infatuation with conditioned things, leading to dispassion." },
  { term: "Nīvaraṇa", meaning: "Hindrance", detail: "The five mental obstacles: sensual desire, ill-will, dullness, restlessness, and doubt.", suttaUid: "sn46.51", suttaRef: "SN 46.51" },
  { term: "Paññā", meaning: "Wisdom / Discernment", detail: "Direct penetrative understanding of the Four Noble Truths and impermanence." },
  { term: "Paṭiccasamuppāda", meaning: "Dependent Origination", detail: "The principle that phenomena arise and cease dependent on conditions.", suttaUid: "sn12.2", suttaRef: "SN 12.2" },
  { term: "Pīti", meaning: "Rapture / Joy", detail: "Uplifting joy arising from ethical clarity and meditative stillness." },
  { term: "Samādhi", meaning: "Immersion / Collectedness", detail: "Unification of mind free from distraction and hindrances." },
  { term: "Sati", meaning: "Mindfulness", detail: "Lucid, remembering presence observing body, feelings, mind, and dhammas.", suttaUid: "mn10", suttaRef: "MN 10" },
  { term: "Sīla", meaning: "Ethical Conduct", detail: "Restraint of body and speech, forming the foundation of stillness and wisdom." },
  { term: "Taṇhā", meaning: "Craving", detail: "Thirsting desire for sense pleasures, becoming, or non-becoming; the origin of suffering." },
  { term: "Upādāna", meaning: "Clinging / Fuel", detail: "Grasping onto sense pleasures, views, rules/observances, and doctrines of self." },
  { term: "Upekkhā", meaning: "Equanimity", detail: "Balanced, unshakeable poise toward pleasant and unpleasant experiences." },
  { term: "Uposatha", meaning: "Observance Day", detail: "Lunar quarter days (Full, New, and Half Moons) dedicated to Dhamma, reflection, and 8 precepts." },
  { term: "Vedanā", meaning: "Feeling Tone", detail: "Pleasant, painful, or neutral affective tone experienced at contact." },
  { term: "Vipassanā", meaning: "Insight", detail: "Seeing phenomena clearly as impermanent, unsatisfactory, and not-self." },
  { term: "Yoniso Manasikāra", meaning: "Wise Attention", detail: "Directing attention skillfully toward the causes and cessation of suffering." },
];

export const STUDY_PATHS: StudyPath[] = [
  {
    id: "foundations",
    title: "Foundations of the Dhamma",
    description: "Essential discourses introducing the Four Noble Truths, the Middle Way, and not-self.",
    suttas: [
      { uid: "sn56.11", ref: "SN 56.11", title: "Setting in Motion the Wheel of Dhamma" },
      { uid: "sn45.8", ref: "SN 45.8", title: "Analysis of the Noble Eightfold Path" },
      { uid: "sn22.59", ref: "SN 22.59", title: "The Characteristic of Not-Self" },
      { uid: "an5.57", ref: "AN 5.57", title: "Subjects for Frequent Recollection" },
      { uid: "mn61", ref: "MN 61", title: "Advice to Rāhula at Ambalaṭṭhikā" },
    ],
  },
  {
    id: "mindfulness-breath",
    title: "Mindfulness & Breath",
    description: "Core instructions on satipaṭṭhāna, breath meditation, and body awareness.",
    suttas: [
      { uid: "mn10", ref: "MN 10", title: "Mindfulness Meditation (Satipaṭṭhāna)" },
      { uid: "mn118", ref: "MN 118", title: "Mindfulness of Breathing (Ānāpānasati)" },
      { uid: "mn119", ref: "MN 119", title: "Mindfulness of the Body" },
      { uid: "sn47.8", ref: "SN 47.8", title: "The Cook (Skillful Observation)" },
      { uid: "sn54.13", ref: "SN 54.13", title: "With Ānanda on Breath Meditation" },
    ],
  },
  {
    id: "ethics-lay-life",
    title: "Ethics & Lay Practice",
    description: "Practical guidance on generosity, precepts, livelihood, and harmonious living.",
    suttas: [
      { uid: "dn31", ref: "DN 31", title: "Advice to Sigāla (Lay Ethics)" },
      { uid: "snp1.8", ref: "Snp 1.8", title: "The Hymn of Goodwill (Karaṇīya Mettā)" },
      { uid: "snp2.4", ref: "Snp 2.4", title: "Discourse on Blessings (Maṅgala)" },
      { uid: "an8.54", ref: "AN 8.54", title: "With Dīghajāṇu (Lay Welfare)" },
      { uid: "an5.177", ref: "AN 5.177", title: "Ethical Trade (Right Livelihood)" },
    ],
  },
  {
    id: "insight-conditionality",
    title: "Conditionality & Insight",
    description: "Discourses on dependent origination, sense-restraint, and letting go.",
    suttas: [
      { uid: "sn12.2", ref: "SN 12.2", title: "Analysis of Dependent Origination" },
      { uid: "sn12.15", ref: "SN 12.15", title: "With Kaccānagotta (Right View)" },
      { uid: "mn18", ref: "MN 18", title: "The Honeyball (Proliferation)" },
      { uid: "ud1.10", ref: "Ud 1.10", title: "With Bāhiya (In the Seen, Just the Seen)" },
      { uid: "sn35.95", ref: "SN 35.95", title: "With Māluṅkyaputta" },
    ],
  },
];

function normalizePaliWord(input: string): string {
  return input
    .toLowerCase()
    .replace(/[ā]/g, "a")
    .replace(/[ī]/g, "i")
    .replace(/[ū]/g, "u")
    .replace(/[ṃṁ]/g, "m")
    .replace(/[ṅñṇ]/g, "n")
    .replace(/[ṭ]/g, "t")
    .replace(/[ḍ]/g, "d")
    .replace(/[ḷ]/g, "l")
    .replace(/[^a-z]/g, "");
}

/**
 * Finds matching Pāli glossary terms within a segment's root/translation text,
 * normalizing diacritics and common Pāli nominal endings.
 */
export function findMatchingPaliTerms(text: string): PaliTerm[] {
  if (!text) return [];
  const rawWords = text.split(/[\s,.;:!?()'"“”‘’—–-]+/).filter(Boolean);
  const normalizedWords = rawWords.map(normalizePaliWord).filter((w) => w.length >= 4);

  return PALI_GLOSSARY.filter((entry) => {
    const parts = entry.term.split(/[\s-]+/).map(normalizePaliWord).filter((p) => p.length >= 4);
    return parts.some((stem) =>
      normalizedWords.some(
        (w) => w === stem || (stem.length >= 4 && w.startsWith(stem))
      )
    );
  });
}
