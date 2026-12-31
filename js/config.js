/* TOEIC Master — config.js (extracted verbatim from app.js) */
export const STORAGE_KEY = 'toeic_master_state_v1';
export const PDF_INK_STORAGE_KEY = 'toeic_master_pdf_ink_v1';
export const NAV_SESSION_KEY = 'toeic_master_nav_v1';
export const SUPABASE_URL = 'https://mzykxsqrkypvoomasrjs.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_GvFDUCKsoHBIjL9nQZQKcQ_PNwlrlY2';
export const LETTERS = ['A', 'B', 'C', 'D'];
export const PART_INFO = {
  1: { name: 'Part 1: Photographs', section: 'listening', desc: 'Chọn mô tả đúng nhất cho hình ảnh.', std: 6 },
  2: { name: 'Part 2: Question-Response', section: 'listening', desc: 'Nghe câu hỏi và chọn câu đáp phù hợp.', std: 25 },
  3: { name: 'Part 3: Conversations', section: 'listening', desc: 'Hội thoại ngắn giữa 2–3 người (nhóm câu).', std: 39 },
  4: { name: 'Part 4: Talks', section: 'listening', desc: 'Thông báo / bài nói ngắn một người (nhóm câu).', std: 30 },
  5: { name: 'Part 5: Incomplete Sentences', section: 'reading', desc: 'Điền từ vựng / ngữ pháp vào chỗ trống.', std: 30 },
  6: { name: 'Part 6: Text Completion', section: 'reading', desc: 'Hoàn thành đoạn văn email / memo (nhóm câu).', std: 16 },
  7: { name: 'Part 7: Reading Comprehension', section: 'reading', desc: 'Đọc hiểu đoạn đơn và đoạn đôi (nhóm câu).', std: 54 }
};

export const VIEW_META = {
  dashboard: { title: 'Dashboard', subtitle: 'Tổng quan tiến độ học tập và luyện thi TOEIC của bạn' },
  flashcards: { title: 'Flashcards', subtitle: 'Học từ vựng chủ đề TOEIC với cơ chế lặp lại ngắt quãng (SM-2)' },
  vocabulary: { title: 'Vocabulary', subtitle: 'Tra cứu, lọc và nghe phát âm toàn bộ ngân hàng từ vựng' },
  grammar: { title: 'Grammar & Rules', subtitle: 'Các thì trọng tâm & quy tắc vàng ăn điểm nhanh Part 5–6 TOEIC' },
  booster: { title: 'TOEIC Booster', subtitle: 'Paraphrase, Bẫy phát âm Part 1–2, Nghe chép Dictation & Collocations' },
  practice: { title: 'Practice Test', subtitle: 'Luyện tập chuyên sâu theo từng Part Listening & Reading' },
  fulltest: { title: 'Full TOEIC Test', subtitle: 'Thi thử 2 kỹ năng Listening (45p) & Reading (75p)' },
  ets2022: { title: 'ETS 2022 (10 Đề)', subtitle: 'Chọn Test 1–10 từ file PDF song song phiếu trả lời 200 câu & chấm điểm' },
  results: { title: 'Result & Statistics', subtitle: 'Chấm điểm chi tiết, giải thích đáp án và lịch sử làm bài' },
  settings: { title: 'Settings', subtitle: 'Giao diện, âm thanh, Export/Import JSON và quản lý dữ liệu' }
};

export const defaultState = () => ({
  theme: 'light',
  speechRate: 1.0,
  speechAccent: 'en-US',
  practiceTranscript: true,
  vocabProgress: {},
  grammarMastered: [],
  boosterStats: { paraphraseRounds: 0, minimalCorrect: 0, dictationDone: [], collocationCorrect: 0 },
  dailyLog: {},
  goal: { targetScore: 750, examDate: '' },
  streak: { count: 0, lastStudyDate: null },
  updatedAt: 0,
  history: [],
  activePractice: null,
  activeFullTest: null,
  activeEts: null,
  etsKeys: {},
  etsNotes: {},
  etsAudioSpeed: 1.0,
  etsAudioBookmarks: {},
  p5_300Progress: {},
  customVocab: [],
  etsPdfEngine: 'auto',
  customQuestions: null
});

export const TOEIC_ACCENT_CODES = ['en-US', 'en-GB', 'en-AU', 'en-CA'];
export const TOEIC_ACCENT_META = {
  'en-US': { code: 'en-US', short: 'US', flag: '🇺🇸', label: 'Anh – Mỹ (US)', sample: 'The quarterly budget meeting has been moved to conference room B.' },
  'en-GB': { code: 'en-GB', short: 'UK', flag: '🇬🇧', label: 'Anh – Anh (UK)', sample: 'Please submit your travel reimbursement schedule before Friday afternoon.' },
  'en-AU': { code: 'en-AU', short: 'AU', flag: '🇦🇺', label: 'Anh – Úc (AU)', sample: 'Our Melbourne warehouse will complete the inventory audit by Thursday.' },
  'en-CA': { code: 'en-CA', short: 'CA', flag: '🇨🇦', label: 'Anh – Canada (CA)', sample: 'All employees must attend the safety briefing at the Toronto headquarters.' },
  random: { code: 'random', short: '4 giọng', flag: '🎲', label: 'Ngẫu nhiên 4 giọng (US/UK/AU/CA)', sample: 'Welcome to the TOEIC Listening practice with four international accents.' }
};


export function getEtsPdfPath(testNum) {
  const padded = String(Number(testNum)).padStart(2, '0');
  return `ets2022/ETS-2022-Test-${padded}.pdf`;
}
const ETS_AUDIO_R2_BASE = 'https://pub-f6c3fdbbfc31439fb17c54c59b0798a8.r2.dev/toeic/ets2022';
const ETS_AUDIO_PART_TIMES = {
  1:  { 1: 0, 2: 264, 3: 812, 4: 1920 },
  2:  { 1: 0, 2: 271, 3: 807, 4: 1917 },
  3:  { 1: 0, 2: 269, 3: 803, 4: 1918 },
  4:  { 1: 0, 2: 261, 3: 796, 4: 1910 },
  5:  { 1: 0, 2: 267, 3: 795, 4: 1917 },
  6:  { 1: 0, 2: 265, 3: 794, 4: 1889 },
  7:  { 1: 0, 2: 264, 3: 798, 4: 1899 },
  8:  { 1: 0, 2: 263, 3: 805, 4: 1897 },
  9:  { 1: 0, 2: 271, 3: 818, 4: 1893 },
  10: { 1: 0, 2: 272, 3: 807, 4: 1904 }
};
export function getEtsAudioR2Url(testNum) {
  const padded = String(Number(testNum)).padStart(2, '0');
  return `${ETS_AUDIO_R2_BASE}/ETS-2022-Test-${padded}.mp3`;
}
export function getEtsAudioLocalUrl(testNum) {
  const padded = String(Number(testNum)).padStart(2, '0');
  return `ets2022-audio/Test${padded}.mp3`;
}
export function getEtsAudioPartTime(testNum, part) {
  const map = ETS_AUDIO_PART_TIMES[Number(testNum)];
  return map && typeof map[Number(part)] === 'number' ? map[Number(part)] : 0;
}
const ETS_SCRIPT_PART_PAGES = { 1: 1, 2: 2, 3: 10, 4: 20 };

export function getEtsScriptR2Url(testNum) {
  const padded = String(Number(testNum)).padStart(2, '0');
  return `${ETS_AUDIO_R2_BASE}/ETS-2022-Test-${padded}-Script.pdf`;
}
export function getEtsScriptPartStartPage(testNum, part) {
  return ETS_SCRIPT_PART_PAGES[Number(part)] || 1;
}
export const ETS_PART_RANGES = [
  { part: 1, section: 'listening', start: 1, end: 6, label: 'Part 1: Photographs (1–6)' },
  { part: 2, section: 'listening', start: 7, end: 31, label: 'Part 2: Question-Response (7–31)' },
  { part: 3, section: 'listening', start: 32, end: 70, label: 'Part 3: Conversations (32–70)' },
  { part: 4, section: 'listening', start: 71, end: 100, label: 'Part 4: Talks (71–100)' },
  { part: 5, section: 'reading', start: 101, end: 130, label: 'Part 5: Incomplete Sentences (101–130)' },
  { part: 6, section: 'reading', start: 131, end: 146, label: 'Part 6: Text Completion (131–146)' },
  { part: 7, section: 'reading', start: 147, end: 200, label: 'Part 7: Reading Comprehension (147–200)' }
];

export const ETS_PART_MINUTES = { 1: 5, 2: 12, 3: 16, 4: 12, 5: 15, 6: 10, 7: 50 };
const ETS_DEFAULT_PART_PAGES = { 1: 2, 2: 6, 3: 7, 4: 11, 5: 17, 6: 20, 7: 24 };
const ETS_TEST_PART_PAGES = {
  3: { 1: 2, 2: 6, 3: 7, 4: 11, 5: 19, 6: 22, 7: 26 }
};

export function getEtsPartStartPage(testNum, part) {
  const map = ETS_TEST_PART_PAGES[Number(testNum)] || ETS_DEFAULT_PART_PAGES;
  return map[Number(part)] || 1;
}
