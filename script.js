import { roles } from "./lib/roles.mjs";

const $ = (id) => document.getElementById(id);
const input = $("filmography");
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

if (photoDemo) {
  $("photo-consent-label").classList.add("hidden");
  $("photo-privacy-note").classList.add("hidden");
} else {
  $("photo-quota").textContent = "선착순 (확인 중)";
  refreshPhotoQuota();
}

async function refreshPhotoQuota() {
  const display = $("photo-quota");
  try {
    const result = await fetch("/api/recommend");
    if (!result.ok) throw new Error("Quota unavailable");
    const { remaining, limit } = await result.json();
    display.textContent = `선착순 (${remaining}/${limit})`;
  } catch {
    display.textContent = "선착순 (확인 불가)";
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
const recommendationLoadingDuration = 3000;

const example = `그곳에 있었다(2026) - 고등학생 시절 무면허 음주 뺑소니 사건의 범인. 그러고 성인이 되어서 본인의 부모님과 약혼녀를 뺑소니로 잃고 기억 수사를 의뢰한 남자.
마지막 공연(2026) - 현실에 부딪혀 음악을 관두기 전 마지막 공연을 하는 무명 가수. 소심하고 답답한 성격.
뒤를 돌아보지 마오(2026)  - 뮤지컬배우를 꿈꾸지만, 현실과 꿈 사이에서 방황하는 청년.
부제(2026) - 같은 대학에 예비 1번을 받은 연인에게 온 추가 합격 전화를 예비 2번인 본인이 타이밍 좋게 대신 받아 등록을 포기시킴. 그 와중에 혼자 대학에 가서 바람까지 피고 연인에게 이별을 고한 뒤, 세월이 지난 후 연인에게 다시 추억을 떠올리며 편지를 쓰지만 반송 당함.
My Crush(2026) - 여주인공이 짝사랑하는 남자. 여자의 반응이 귀여워서 계속 괜히 모르는 척 함.`;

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
    heading.append(element("h3", role.role),
      element("p", [`《${role.work}》`, role.kind, role.genre].join(" · "), "role-genre"));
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

function readFilmography(text) {
  const entries = text.normalize("NFC").split(/\n+/).map((line) => {
    const parts = line.split(/\s*[—–:]\s*|\s+-\s+/);
    return parts.length > 1 ? parts.slice(1).join(" ").trim() : line.trim();
  }).filter(Boolean);

  const candidates = koreanOnly.checked ? roles.filter((role) => role.country === "KR") : roles;
  const ranked = candidates.map((role) => {
    const matches = role.tags.map((tag) => ({ tag, entries: entries.filter((line) => line.includes(tag)).length }))
      .filter(({ entries }) => entries)
      .sort((a, b) => b.entries - a.entries);
    return { role, matches, score: matches.reduce((sum, match) => sum + match.entries ** 2, 0) };
  }).sort((a, b) => b.score - a.score);

  const similar = ranked[0];
  if (!similar?.score) return [];
  const contrast = ranked
    .filter(({ role }) => role.id !== similar.role.id && role.tone !== similar.role.tone)
    .sort((a, b) => a.score - b.score ||
      Number(a.role.kind === similar.role.kind) - Number(b.role.kind === similar.role.kind))[0];
  const cues = similar.matches.slice(0, 3).map(({ tag, entries }) => `‘${tag}’(입력 ${entries}줄)`).join(", ");
  const cards = [{
    role: similar.role, label: "지금까지 해온 거랑 비슷한...",
    reasonLines: [`${cues} 단서와 맞닿은 ${similar.role.tone} 장면이에요.`, similar.role.exercise]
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
$("example-button").addEventListener("click", () => { input.value = example; input.focus(); });
$("clear-filmography").addEventListener("click", () => {
  input.value = "";
  message("");
  input.focus();
});
$("text-file").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  if (!/\.(txt|md)$/i.test(file.name) || file.size > 24000) {
    message("24KB 이하의 .txt 또는 .md 파일을 선택해 주세요.");
    return;
  }
  try {
    const text = await file.text();
    if (text.length > input.maxLength) {
      message("6,000자 이하의 텍스트를 입력해 주세요.");
      return;
    }
    input.value = text;
    message("");
  } catch {
    message("텍스트 파일을 읽을 수 없어요. 내용을 복사해 붙여넣어 주세요.");
  }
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
  return { id: examples[Math.floor(Math.random() * examples.length)], features };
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
    if (!role || !Array.isArray(data.features) || !data.features.length) throw new Error("empty results");
    const cards = [{
      role,
      intro: photoDemo
        ? `추천 배역은 《${role.work}》의 ${role.role}!`
        : `사진의 ‘${data.anchor}’에서 떠올린 배역은 《${role.work}》의 ${role.role}!`,
      reasonLines: photoDemo ? [role.exercise] : [`연출 포인트는 ${role.look}이에요.`, role.exercise]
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
