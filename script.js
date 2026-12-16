import { roles } from "./lib/roles.mjs";

const $ = (id) => document.getElementById(id);
const input = $("filmography");
const exampleButton = $("example-button");
const koreanOnly = $("korean-only");
const consent = $("photo-consent");
const camera = $("camera");
const cameraPreview = $("camera-preview");
const captureButton = $("capture-button");
const captureCountdown = $("capture-countdown");
const preview = $("preview");
const photoSubmit = $("photo-submit");
const retakePhoto = $("retake-photo");
const photoFile = $("photo-file");
const cameraButton = $("camera-button");
const photoDemo = false;
const photoQuotaLabel = "관상 봐주는 건 선착순이여요.";

if (photoDemo) {
  $("photo-consent-label").classList.add("hidden");
  $("photo-privacy-note").classList.add("hidden");
} else {
  $("photo-quota").textContent = `${photoQuotaLabel} (확인 중)`;
  refreshPhotoQuota();
}

async function refreshPhotoQuota() {
  const display = $("photo-quota");
  try {
    const result = await fetch("/api/recommend");
    if (!result.ok) throw new Error("Quota unavailable");
    const { remaining, limit } = await result.json();
    display.textContent = `${photoQuotaLabel} (${remaining}/${limit})`;
  } catch {
    display.textContent = `${photoQuotaLabel} (확인 불가)`;
  }
}

let photo = "";
let webcamPhoto = false;
let stream;
let captureTimer;
let mode = "photo";
let revision = 0;
let request;
let preparing = false;
let filmographyTimer;
let lastFilmographyExample;
const recommendationLoadingDuration = 3000;

const filmographyExamples = [
  `Bunker(2026) — 출판 편집자로, 억만장자를 위한 생존 벙커를 설계하려는 남편과 충돌하며 17년의 결혼생활을 되돌아보는 인물
La bola negra(2026) — 스페인 내전기 카바레 공연자로, 화려한 노래와 춤 뒤에 복잡한 현실을 품고 살아가는 인물.
The Invite(2026) — 이웃 부부의 저녁 식사에 초대된 심리치료사로, 대화를 통해 타인의 결혼생활에 숨은 균열을 드러내다가 자신의 관계도 마주하는 인물.
The Bride!(2026) — 남성 중심 사회에서 인정받으려 애쓰며, 프랑켄슈타인과 신부의 도주 사건을 추적하는 여성 탐정.
페라리(2023) — 엔초 페라리의 아내이자 사업 동반자로, 아들을 잃은 슬픔과 회사의 위기 속에서 남편과 격렬하게 충돌하는 인물`,
  `100일의 거짓말(2026) — 경성 최고의 소매치기로, 독립군과 거래한 뒤 신분을 위장해 조선총독부에 잠입하는 인물.
부활남: 더 레드(2026) — 특별한 능력을 지닌 미스터리한 인물로, 더 큰 이야기의 존재를 암시하며 등장한다.
친애하는 X(2025) — 불행한 과거에서 벗어나 정상에 오르기 위해 가면을 쓰고 주변 사람들을 이용하는 배우.
닭강정(2024) — 아버지의 회사에 들렀다가 의문의 기계에 들어가 닭강정으로 변해 버리는 딸.
마이 데몬(2023–2024) — 냉철한 재벌 상속녀로, 한순간 능력을 잃은 악마 정구원과 계약 결혼을 하게 되는 인물.`,
  `<수상한 과외쌤> - “마! 뭘 그런 거 갖고 찌그러져있노~” 경상도 출신 슈퍼쾌녀
<앵콜!> - 남자 주인공이 바로 호감을 갖는 호감형 인상의 청순 소개팅녀.
<삐에로는 나를 보고 웃지> - 삐에로 트라우마를 갖고 있는 영화과 4학년.
<Cheat Chat Love> - 전형적인 로코 여주, 그러나 바람을 피는 듯, 비밀을 숨긴.
<미래의 하루> - 누군가에게 쫓기며 불안해하는 다크서클 가득한 여자.
<불쾌락> - 도파민에 중독되어 영화 한편도 가만히 못 보는 초췌한 여자.`,
  `너 말고 다른 연애(2026) — 이미도의 대학 동기로, 포기하지 않고 꿈을 좇아 성공한 신인 감독.
유부녀 킬러(2026) — 범죄 피해의 아픔을 지녔지만 사적 복수 대신 법적 심판을 믿으며 킬러 ‘킹피셔’를 추적하는 형사
취사병 전설이 되다(2026) — 고급 입맛과 강한 자의식을 지닌 중대장으로, 원하는 것을 얻기 위해 병사들을 제멋대로 부리는 대위.
사냥개들 시즌2(2026) — 건우와 함께 돈과 폭력이 지배하는 글로벌 불법 복싱 리그에 맞서 싸우는 복서.
월간남친(2026) — 가상 연애 서비스 속에서 진지하면서도 능청스러운 모습으로 로맨틱한 상황을 만들어내는 소방관.`
];

function message(text) {
  $("input-message").textContent = text;
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function sourceLink(role) {
  const link = element("a", "전체 대사 읽기", "role-source");
  link.href = role.source;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

const reactionPhotos = [
  "assets/reaction-thumbs-up.jpg",
  "assets/reaction-smile.jpg",
  "assets/reaction-surprise.jpg",
  "assets/reaction-idea.jpg",
  "assets/reaction-kiyeon.jpg"
];

function renderCards(cards, speech) {
  $("result-reaction").src = reactionPhotos[Math.floor(Math.random() * reactionPhotos.length)];
  const speechBubble = $("result-speech");
  speechBubble.textContent = speech;
  speechBubble.classList.toggle("hidden", !speech);
  $("role-cards").replaceChildren(...cards.map(({ role, intro, reasonLines, label }) => {
    const article = element("article", "", "role-card");
    article.style.setProperty("--card-color", "#8061a3");
    article.style.setProperty("--card-tint", "#f1ecf7");
    const dialogue = element("div", "", "role-dialogue");
    const excerpt = element("blockquote", role.quoteKo);
    excerpt.lang = "ko";
    excerpt.cite = role.source;
    dialogue.append(element("span", "대사"), excerpt);
    if (label) article.append(element("span", label, "role-type"));
    const heading = element("div", "", "role-heading");
    const title = element("h3", role.role);
    if (role.actor) {
      const credit = role.production ? `${role.actor} · ${role.production}` : `${role.actor} 배우`;
      title.append(" ", element("span", credit, "role-actor"));
    }
    heading.append(title, element("p", [`《${role.work}》`, role.kind, role.genre].join(" · "), "role-genre"));
    const basis = element("p", "", "role-basis");
    if (intro) basis.append(element("strong", intro));
    reasonLines.forEach((line, index) => {
      if (index > 0) basis.append(document.createElement("br"));
      basis.append(line);
    });
    article.append(heading, element("p", role.scene, "role-character"), basis, dialogue, sourceLink(role));
    return article;
  }));
  $("input-view").classList.add("hidden");
  $("input-panel").setAttribute("aria-labelledby", "results-title");
  $("results").classList.remove("hidden");
  $("results-title").focus();
}

function pickTiedMatch(ranked, compare) {
  const [first] = ranked;
  if (!first) return undefined;
  const tied = ranked.filter((match) => compare(match, first) === 0);
  return tied.length > 1 ? tied[Math.floor(Math.random() * tied.length)] : first;
}

function readFilmography(text) {
  const entries = text.normalize("NFC").split(/\n+/).map((line) => {
    const separator = line.match(/\s+[—–-]\s+/) ?? line.match(/\s*[—–:]\s*/);
    if (!separator) return { title: "", description: line.trim() };
    return {
      title: line.slice(0, separator.index).trim(),
      description: line.slice(separator.index + separator[0].length).trim()
    };
  }).filter(({ description }) => description);

  const candidates = koreanOnly.checked ? roles.filter((role) => role.country === "KR") : roles;
  const compareSimilarity = (a, b) => b.score - a.score;
  const ranked = candidates.map((role) => {
    const matches = role.tags.map((tag) => entries.filter(({ description }) => description.includes(tag)))
      .filter((matchedEntries) => matchedEntries.length)
      .sort((a, b) => b.length - a.length);
    return { role, matches, score: matches.reduce((sum, matchedEntries) => sum + matchedEntries.length ** 2, 0) };
  }).sort(compareSimilarity);

  if (!ranked[0]?.score) return [];
  const similar = pickTiedMatch(ranked, compareSimilarity);
  const compareContrast = (a, b) => a.score - b.score ||
    Number(a.role.kind === similar.role.kind) - Number(b.role.kind === similar.role.kind);
  const contrastCandidates = ranked
    .filter(({ role }) => role.id !== similar.role.id && role.tone !== similar.role.tone)
    .sort(compareContrast);
  const contrast = pickTiedMatch(contrastCandidates, compareContrast);
  const titles = [...new Set(similar.matches.slice(0, 3).flat().map(({ title }) => title).filter(Boolean))];
  const sourceWorks = titles.map((title) => `《${title}》`).join(", ");
  const reason = sourceWorks
    ? `${sourceWorks}에서 하신 캐릭터를 보고 떠올랐어요!`
    : "입력해 주신 캐릭터 설명을 보고 떠올랐어요!";
  const cards = [{
    role: similar.role, label: "지금까지 해온 거랑 비슷한...",
    reasonLines: [reason, similar.role.exercise]
  }];
  if (contrast) cards.push({
    role: contrast.role, label: "반전 매력을 보여줄 수 있는...",
    reasonLines: [`‘${similar.role.tone}’과 다른 ‘${contrast.role.tone}’을 연습해볼 장면이에요.`, contrast.role.exercise]
  });
  return cards;
}

function stopCamera() {
  clearInterval(captureTimer);
  captureTimer = undefined;
  captureCountdown.classList.add("hidden");
  captureCountdown.textContent = "";
  captureButton.disabled = false;
  stream?.getTracks().forEach((track) => track.stop());
  stream = undefined;
  camera.srcObject = null;
  cameraPreview.classList.add("hidden");
  captureButton.classList.add("hidden");
}

function canUsePhoto() {
  return photoDemo || consent.checked;
}

function syncRecommendationLoading() {
  const loading = Boolean(request) || filmographyTimer !== undefined;
  $("input-panel").classList.toggle("is-recommendation-loading", loading);
  $("recommendation-loading").classList.toggle("hidden", !loading);
  $("text-form").classList.toggle("hidden", mode !== "text" || loading);
}

function syncPhotoControls() {
  const canUse = canUsePhoto();
  syncRecommendationLoading();
  $("photo-controls").classList.toggle("hidden", !canUse || Boolean(request));
  cameraButton.classList.toggle("hidden", photoDemo && Boolean(stream));
  cameraButton.disabled = !canUse || Boolean(request) || preparing;
  photoSubmit.classList.toggle("hidden", !photo);
  photoSubmit.disabled = !canUse || !photo || Boolean(request) || preparing;
  retakePhoto.classList.toggle("hidden", !webcamPhoto || !photo);
  retakePhoto.disabled = cameraButton.disabled;
}

syncPhotoControls();

function clearPhoto() {
  revision++;
  preparing = false;
  request?.abort();
  request = undefined;
  stopCamera();
  photo = "";
  webcamPhoto = false;
  photoFile.value = "";
  preview.removeAttribute("src");
  preview.classList.add("hidden");
  syncPhotoControls();
}

function switchMode(next) {
  if (next === mode) return;
  clearTimeout(filmographyTimer);
  filmographyTimer = undefined;
  clearPhoto();
  consent.checked = false;
  mode = next;
  syncPhotoControls();
  $("text-mode").setAttribute("aria-pressed", String(next === "text"));
  $("photo-mode").setAttribute("aria-pressed", String(next === "photo"));
  $("photo-form").classList.toggle("hidden", next !== "photo");
  $("photo-checklist").classList.remove("hidden");
  $("results").classList.add("hidden");
  message("");
}

function preparePhoto(source, width, height) {
  if (!width || !height) throw new Error("empty image");
  const scale = Math.min(1, 768 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d", { alpha: false });
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  photo = canvas.toDataURL("image/jpeg", 0.75);
  webcamPhoto = source === camera;
  preview.src = photo;
  preview.classList.remove("hidden");
  syncPhotoControls();
}

$("text-mode").addEventListener("click", () => switchMode("text"));
$("photo-mode").addEventListener("click", () => switchMode("photo"));
koreanOnly.addEventListener("change", () => {
  if (request) {
    request.abort();
    request = undefined;
    syncPhotoControls();
  }
  if (!$("results").classList.contains("hidden") || mode === "photo" && photo) {
    $("results").classList.add("hidden");
    message("바뀐 옵션으로 배역 추천을 다시 받아보세요.");
  }
});
exampleButton.addEventListener("click", () => {
  const availableExamples = filmographyExamples.filter((example) => example !== lastFilmographyExample);
  lastFilmographyExample = availableExamples[Math.floor(Math.random() * availableExamples.length)];
  input.value = lastFilmographyExample;
  exampleButton.textContent = "다른 예시 불러오기";
  message("");
  input.focus();
});
$("clear-filmography").addEventListener("click", () => {
  input.value = "";
  message("");
  input.focus();
});

$("text-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (mode !== "text" || filmographyTimer !== undefined) return;
  const cards = readFilmography(input.value);
  if (!cards.length) {
    $("results").classList.add("hidden");
    message("목록과 연결할 단서를 찾지 못했어요. 예전 배역이 한 행동이나 겪은 갈등을 한 줄 더 적어 주세요.");
    return;
  }
  message("");
  filmographyTimer = setTimeout(() => {
    filmographyTimer = undefined;
    syncRecommendationLoading();
    renderCards(cards, "이런 캐릭터가 딱이에요. 당장 연습 시작!!!");
  }, recommendationLoadingDuration);
  syncRecommendationLoading();
});

consent.addEventListener("change", () => {
  if (!consent.checked) {
    clearPhoto();
    $("results").classList.add("hidden");
    message("");
  }
  syncPhotoControls();
});

async function openCamera() {
  if (!canUsePhoto()) return;
  clearPhoto();
  const attempt = revision;
  preparing = true;
  syncPhotoControls();
  message("");
  try {
    const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
    if (attempt !== revision) {
      media.getTracks().forEach((track) => track.stop());
      return;
    }
    stream = media;
    camera.srcObject = media;
    cameraPreview.classList.remove("hidden");
    captureButton.classList.remove("hidden");
  } catch {
    if (attempt === revision) message("카메라를 열 수 없어요. 권한을 확인하거나 사진 파일을 선택해 주세요.");
  } finally {
    if (attempt === revision) { preparing = false; syncPhotoControls(); }
  }
}

cameraButton.addEventListener("click", openCamera);
retakePhoto.addEventListener("click", openCamera);

captureButton.addEventListener("click", () => {
  if (captureTimer !== undefined || !canUsePhoto() || !stream) return;
  if (camera.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !camera.videoWidth) {
    message("카메라 영상이 준비되면 다시 찍어 주세요.");
    return;
  }
  captureButton.disabled = true;
  const countdownWords = ["하나", "둘", "셋", "치즈~"];
  const stepDuration = 500;
  const cheeseDuration = 800;
  captureCountdown.textContent = countdownWords[0];
  captureCountdown.classList.remove("hidden");
  message("");
  const startedAt = performance.now();
  let cheeseAt;
  captureTimer = setInterval(() => {
    const now = performance.now();
    const step = Math.min(3, Math.floor((now - startedAt) / stepDuration));
    const word = countdownWords[step];
    if (captureCountdown.textContent !== word) captureCountdown.textContent = word;
    if (step < 3) return;
    if (cheeseAt === undefined) {
      cheeseAt = now;
      return;
    }
    if (now - cheeseAt < cheeseDuration) return;
    try {
      if (camera.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) throw new Error("Camera frame unavailable");
      preparePhoto(camera, camera.videoWidth, camera.videoHeight);
      message("");
    } catch {
      message("사진을 만들 수 없어요. 다시 찍거나 사진 파일을 선택해 주세요.");
    } finally {
      stopCamera();
      syncPhotoControls();
    }
  }, 50);
});

photoFile.addEventListener("change", async () => {
  const file = photoFile.files[0];
  if (!file) return;
  if (!canUsePhoto()) {
    photoFile.value = "";
    message("사진 분석 안내를 확인하고 동의한 뒤 사진을 선택해 주세요.");
    return;
  }
  clearPhoto();
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 12_000_000) {
    message("12MB 이하의 JPEG, PNG, WebP 사진을 선택해 주세요.");
    return;
  }
  const attempt = revision;
  preparing = true;
  syncPhotoControls();
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (attempt !== revision) return;
    preparePhoto(image, image.naturalWidth, image.naturalHeight);
    message("");
  } catch {
    if (attempt === revision) message("사진을 읽을 수 없어요. 다른 파일을 선택해 주세요.");
  } finally {
    URL.revokeObjectURL(url);
    if (attempt === revision) { preparing = false; syncPhotoControls(); }
  }
});

const photoErrors = {
  unconfigured: "사진 분석 서버의 설정이 필요해요. README의 ‘사진 체험 연결하기’를 확인해 주세요.",
  quota: "전시 사진 요청 한도에 도달했어요. 필모그래피 모드를 이용해 주세요.",
  busy: "사진 요청이 몰렸어요. 잠시 후 다시 시도해 주세요.",
  analysis_unavailable: "사진 분석 서비스에서 결과를 받지 못했어요. 잠시 뒤 다시 시도해 주세요.",
  analysis_timeout: "사진 분석 응답을 기다리는 시간이 초과됐어요. 잠시 뒤 다시 시도해 주세요.",
  unclear: "사진에서 장면 단서를 찾기 어려워요. 본인만 선명하게 보이도록 다시 찍어 주세요.",
  invalid: "사진을 보낼 수 없어요. 사진을 다시 선택해 주세요."
};

const demoRoleIds = ["haejun", "hong-beomja", "carmen"];
const featureLines = {
  openEyes: { lead: "눈이 크고 또렷하고, 👀", full: "눈이 크고 또렷하다! 👀" },
  narrowEyes: { lead: "눈매가 가늘고, 👀", full: "눈매가 가늘어 보여. 👀" },
  widerBrowGap: { lead: "눈썹 사이는 살짝 넓고,", full: "눈썹 사이가 살짝 넓구나! 🤨" },
  ovalFace: { lead: "얼굴은 갸름하고, 🥚", full: "얼굴은 갸름해! 🥚" },
  roundFace: { lead: "얼굴은 동글동글하고, 🍡", full: "얼굴이 동글동글하다! 🍡" },
  angularJaw: { lead: "턱선은 각이 딱 잡혀 있고,", full: "턱선에 각이 딱 보여! ✨" },
  bangs: { lead: "앞머리가 이마를 살짝 덮고 있고,", full: "앞머리가 이마를 쏙 덮었어!" },
  openForehead: { lead: "이마가 훤히 보이고,", full: "이마가 훤히 보인다! ✨" },
  shortHair: { lead: "머리는 짧고, 💇", full: "머리는 짧게 정리했구나! 💇" },
  looseHair: { lead: "머리는 자연스럽게 내렸고,", full: "머리는 자연스럽게 내렸어." },
  tiedHair: { lead: "머리는 뒤로 묶었고, 🎀", full: "머리를 뒤로 딱 묶었다! 🎀" },
  direct: { lead: "카메라를 똑바로 보고 있고, 📸", full: "카메라를 빤히 보고 있어! 📸" },
  aside: { lead: "옆을 슬쩍 보고 있고,", full: "옆을 슬쩍 보고 있어! 👀" },
  down: { lead: "시선은 아래를 향하고 있고,", full: "시선은 아래로! 👇" },
  smile: { lead: "입꼬리가 살짝 올라가 있고, 😊", full: "입꼬리가 씩 올라갔어! 😊" },
  neutral: { lead: "입은 앙~ 다물고 있고, 😗", full: "입은 앙~ 다물고 있구나. 😗" },
  upright: { lead: "자세는 쭉 펴져 있고,", full: "자세가 쭉 펴져 있어! ✨" },
  leaning: { lead: "몸은 살짝 기울였고,", full: "몸을 살짝 기울인 게 보여." },
  formal: { lead: "옷도 깔끔하게 차려입었고,", full: "옷을 깔끔하게 차려입었어! ✨" },
  casual: { lead: "옷은 편하게 입었고, 👕", full: "옷차림은 편안해 보여. 👕" }
};
const demoFeatureOptions = [
  ["와, 눈이 꽤 크다! 👀", "눈매가 또렷해! 👀", "눈꼬리가 살짝 올라갔어. 👀"],
  [featureLines.ovalFace.full, featureLines.roundFace.full, "턱선이 딱 보여! ✨"],
  ["눈썹은 꽤 짙어. 🤨", "눈썹이 일자로 쭉! 🤨", "눈썹이 살짝 둥글게 휘었구나! 🤨"],
  ["입술은 도톰하다! 🫦", "입술은 얇은 편이야. 🫦", featureLines.smile.full]
];

function photoSpeech({ features, featureKeys = [] }) {
  return features.map((feature, index) => {
    const line = featureLines[featureKeys[index]];
    if (!line) return feature;
    const nextLine = featureLines[featureKeys[index + 1]];
    return index % 2 === 0 && nextLine ? line.lead : line.full;
  }).join(" ");
}

function demoPhotoRecommendation() {
  const examples = koreanOnly.checked
    ? demoRoleIds.filter((id) => roles.some((role) => role.id === id && role.country === "KR"))
    : demoRoleIds;
  const hiddenOption = Math.floor(Math.random() * demoFeatureOptions.length);
  const features = demoFeatureOptions
    .filter((_, index) => index !== hiddenOption)
    .map((options) => options[Math.floor(Math.random() * options.length)]);
  const index = Math.floor(Math.random() * examples.length);
  const contrastIndex = (index + 1 + Math.floor(Math.random() * (examples.length - 1))) % examples.length;
  return { id: examples[index], contrast: { id: examples[contrastIndex] }, features };
}

$("photo-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!canUsePhoto() || !photo || request || preparing) return;
  const current = new AbortController();
  request = current;
  const loadingUntil = performance.now() + recommendationLoadingDuration;
  const timer = setTimeout(() => current.abort(), 25000);
  $("photo-checklist").classList.add("hidden");
  syncPhotoControls();
  $("results").classList.add("hidden");
  message("");
  try {
    let data;
    if (photoDemo) {
      data = demoPhotoRecommendation();
    } else {
      const result = await fetch("/api/recommend", {
        method: "POST", signal: current.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consent: true, image: photo, koreanOnly: koreanOnly.checked })
      });
      if (request !== current) return;
      if ([404, 405].includes(result.status) || !result.headers.get("content-type")?.includes("application/json")) {
        const local = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
        message(local
          ? "이 미리보기에서는 사진 분석 서버가 실행되지 않아요. 터미널에서 npm run dev를 실행한 뒤 localhost:3000으로 열어 주세요."
          : "이 주소에 사진 분석 함수가 연결되지 않았어요. 배포 설정을 확인해 주세요.");
        return;
      }
      data = await result.json();
      if (request !== current) return;
      if (!result.ok) {
        message(photoErrors[data.error] || "사진 분석에 실패했어요. 잠시 뒤 다시 시도하거나 필모그래피를 이용해 주세요.");
        return;
      }
    }
    const role = roles.find((candidate) => candidate.id === data.id);
    const contrast = roles.find((candidate) => candidate.id === data.contrast?.id);
    if (!role || !contrast || role.id === contrast.id || !Array.isArray(data.features) || !data.features.length) {
      throw new Error("empty results");
    }
    const cards = [{
      role, label: "관상에 어울리는...",
      intro: photoDemo
        ? `추천 배역은 《${role.work}》의 ${role.role}!`
        : `사진의 ‘${data.anchor}’에서 떠올린 배역은 《${role.work}》의 ${role.role}!`,
      reasonLines: photoDemo ? [role.exercise] : [`연출 포인트는 ${role.look}이에요.`, role.exercise]
    }, {
      role: contrast, label: "진~짜 안 어울리는...",
      intro: `반전으로 도전할 배역은 《${contrast.work}》의 ${contrast.role}!`,
      reasonLines: photoDemo ? [contrast.exercise] : [
        data.contrast.anchor
          ? `사진 속 ‘${data.contrast.anchor}’에서 느껴지는 분위기를 바꿔 연기해 보세요.`
          : "첫 추천과 다른 연기 톤에 도전해 보세요.",
        `연출 포인트는 ${contrast.look}이에요.`,
        contrast.exercise
      ]
    }];
    const remaining = loadingUntil - performance.now();
    if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
    if (request !== current) return;
    clearPhoto();
    consent.checked = false;
    syncPhotoControls();
    message("");
    renderCards(cards, photoSpeech(data));
  } catch {
    if (request === current) {
      message(current.signal.aborted
        ? "사진 분석 시간이 초과됐어요. 잠시 뒤 다시 시도해 주세요."
        : "사진 분석에 연결하지 못했어요. 서버가 실행 중인지 확인한 뒤 다시 시도해 주세요.");
    }
  } finally {
    clearTimeout(timer);
    if (!photoDemo) refreshPhotoQuota();
    if (request === current) { request = undefined; syncPhotoControls(); }
  }
});

$("restart").addEventListener("click", () => {
  clearPhoto();
  koreanOnly.checked = false;
  consent.checked = false;
  syncPhotoControls();
  input.value = "";
  lastFilmographyExample = undefined;
  exampleButton.textContent = "예시 불러오기";
  $("photo-checklist").classList.remove("hidden");
  $("results").classList.add("hidden");
  $("input-view").classList.remove("hidden");
  $("input-panel").setAttribute("aria-labelledby", "input-title");
  $("role-cards").replaceChildren();
  $("result-reaction").removeAttribute("src");
  message("");
  $(mode === "text" ? "text-mode" : "photo-mode").focus();
});
window.addEventListener("pagehide", () => {
  clearTimeout(filmographyTimer);
  filmographyTimer = undefined;
  clearPhoto();
  consent.checked = false;
  syncPhotoControls();
});
