// ===== 편집 사이드바 =====
(function () {
  const editor = document.getElementById("sidebar");
  const body = document.getElementById("editor-body");
  const openBtn = document.getElementById("openBtn");
  const defaults = []; // 초기화용 원본 값
  const autosizers = []; // 텍스트 영역 높이 자동 조절 함수
  const imageClears = []; // 초기화용 카드 이미지 제거 함수
  const imageSlots = []; // 상태 저장용 이미지 슬롯 (get / set / clear)
  let expandedN = 0; // 현재 확대된 카드 번호 (0 = 없음)
  let resetExpand = () => {}; // 초기화용 카드 확대 해제 함수
  const cards = document.querySelectorAll(".card");

  // 카드별 그룹 이름 지정
  document.querySelectorAll(".card").forEach((card, i) => {
    card.querySelectorAll("[data-edit]").forEach((el) => {
      el.dataset.group = "카드 " + (i + 1);
    });
  });

  // 그룹 -> 필드 목록 (DOM 순서대로)
  const groups = new Map();
  // 출처 입력: 값이 있으면 앞에 접두 기호(ⓒ)를 자동으로 붙이고, 비어 있으면 아무것도 표시하지 않음
  const RATINGS = ["ALL", "12", "15", "19", "제한상영가"];
  const ratingText = (v) => (/^\d+$/.test(v) ? v + "+" : v); // 숫자는 12+ 처럼 표시
  const show = (f, v) => {
    if (f.type === "rating") return ratingText(v);
    if (!f.prefix) return v;
    const t = v.replace(/^\s*[ⓒ©]\s*/, "");
    return t ? f.prefix + t : "";
  };
  const runAutosize = () =>
    autosizers.forEach((fn) => fn());
  window.addEventListener("resize", runAutosize);
  const shared = new Map(); // data-edit-all: 같은 이름은 하나의 입력으로 묶음

  document
    .querySelectorAll("[data-edit], [data-edit-all]")
    .forEach((el) => {
      const group = el.dataset.group || "기타";
      const allName = el.dataset.editAll;
      const label = allName || el.dataset.edit;
      const text = el.textContent
        .trim()
        .replace(/\s+/g, " ");

      if (allName) {
        if (shared.has(allName)) {
          shared.get(allName).els.push(el);
          return;
        }
        const field = {
          label,
          type: "text",
          els: [el],
          value: text,
        };
        shared.set(allName, field);
        if (!groups.has(group)) groups.set(group, []);
        groups.get(group).push(field);
      } else {
        if (!groups.has(group)) groups.set(group, []);
        groups
          .get(group)
          .push({
            label,
            type: el.dataset.type || "text",
            els: [el],
            value:
              el.dataset.type === "rating"
                ? "19"
                : el.dataset.prefix
                  ? text.replace(/^[ⓒ©]\s*/, "")
                  : text,
            prefix: el.dataset.prefix,
            rows: el.dataset.rows,
            maxLines: el.dataset.maxlines,
            maxVisual: el.dataset.maxvisual,
          });
      }
    });

  // 이미지 삽입 + 휠 확대 / 드래그 이동 (카드와 히어로가 같은 방식 사용)
  // poster: 이벤트·크기 기준 영역, layerParent: 이미지 레이어가 들어갈 요소
  function setupImage(poster, layerParent, labelText) {
    const imageField = document.createElement("div");
    imageField.className = "image-field";
    const imgCaption = document.createElement("span");
    imgCaption.className = "image-field__label";
    imgCaption.textContent = labelText;
    const imgRow = document.createElement("div");
    imgRow.className = "ep-img";
    const imgLabel = document.createElement("label");
    imgLabel.className = "imgBtn";
    const imgBtnText = document.createElement("span");
    imgBtnText.textContent = "이미지 추가";
    const file = document.createElement("input");
    file.type = "file";
    file.accept = "image/*";
    const del = document.createElement("button");
    del.type = "button";
    del.className = "imgDel";
    del.textContent = "삭제";
    del.hidden = true; // 이미지가 있을 때만 표시
    let url = null;
    let source = null; // 현재 이미지 원본(File/Blob): 상태 저장용

    // 이미지 레이어 (포스터 안에서 확대/이동)
    const layer = document.createElement("div");
    layer.className = "card__img";
    layerParent.prepend(layer);
    const view = { s: 1, x: 0, y: 0 };
    const nat = { w: 0, h: 0 }; // 원본 이미지 크기

    // 이미지는 칸을 빈틈없이 채우도록(cover) 넣고 칸 밖은 클리핑됨.
    // 이동 범위: 이미지 가장자리가 칸 안으로 들어와 흰 여백이 보이지 않는 범위까지만
    const apply = () => {
      const W = poster.offsetWidth;
      const H = poster.offsetHeight;
      let maxX = 0;
      let maxY = 0;
      if (nat.w) {
        // 레이어 자체를 cover 크기(칸을 채우는 최소 크기)로 만들어 칸 중앙에 배치.
        // -> 이동해도 이미지 바깥이 레이어 경계에 잘리지 않음
        const base = Math.max(W / nat.w, H / nat.h);
        const lw = nat.w * base;
        const lh = nat.h * base;
        layer.style.cssText +=
          ";right:auto;bottom:auto;left:50%;top:50%;width:" +
          lw +
          "px;height:" +
          lh +
          "px;margin-left:" +
          -lw / 2 +
          "px;margin-top:" +
          -lh / 2 +
          "px";
        maxX = Math.max(0, (lw * view.s - W) / 2);
        maxY = Math.max(0, (lh * view.s - H) / 2);
      }
      view.x = Math.max(-maxX, Math.min(maxX, view.x));
      view.y = Math.max(-maxY, Math.min(maxY, view.y));
      layer.style.transform =
        "translate(" +
        view.x +
        "px, " +
        view.y +
        "px) scale(" +
        view.s +
        ")";
    };
    new ResizeObserver(() => apply()).observe(poster); // 호버로 칸 크기가 바뀌어도 여백 방지
    const resetView = () => {
      view.s = 1;
      view.x = 0;
      view.y = 0;
      apply();
    };
    // 수정 화면 축소 비율 보정 (마우스 이동량 -> 실제 이동량)
    const ratio = () =>
      poster.getBoundingClientRect().width /
        poster.offsetWidth || 1;

    const clear = () => {
      if (url) URL.revokeObjectURL(url);
      url = null;
      source = null;
      layer.style.backgroundImage = "";
      poster.classList.remove("has-image");
      poster.removeAttribute("title");
      nat.w = 0;
      nat.h = 0;
      resetView();
      file.value = "";
      imgBtnText.textContent = "이미지 추가";
      del.hidden = true;
    };
    // 이미지 불러오기 (파일 선택 / 저장된 상태 복원 공용). saved: 저장해 둔 확대·이동 값
    const load = (blob, saved) =>
      new Promise((resolve) => {
        if (url) URL.revokeObjectURL(url);
        source = blob;
        url = URL.createObjectURL(blob);
        const myUrl = url;
        layer.style.backgroundImage = 'url("' + url + '")';
        poster.classList.add("has-image");
        poster.title =
          "휠: 확대/축소 · 드래그: 이동 · 더블클릭: 원위치";
        imgBtnText.textContent = "이미지 변경";
        del.hidden = false;
        nat.w = 0;
        nat.h = 0;
        resetView();
        const probe = new Image();
        probe.onload = () => {
          if (url !== myUrl) return resolve(); // 그 사이 다른 이미지로 바뀜
          nat.w = probe.naturalWidth;
          nat.h = probe.naturalHeight;
          if (saved) {
            view.s = saved.s;
            view.x = saved.x;
            view.y = saved.y;
          }
          apply();
          resolve();
        };
        probe.onerror = () => resolve();
        probe.src = url;
      });
    file.addEventListener("change", () => {
      const picked = file.files[0];
      if (picked) load(picked);
    });
    del.addEventListener("click", clear);

    // 마우스 오버 상태에서 휠로 확대/축소
    poster.addEventListener(
      "wheel",
      (e) => {
        if (!url) return;
        e.preventDefault();
        view.s = Math.max(
          1,
          Math.min(
            5,
            view.s * Math.exp(-e.deltaY * 0.0015),
          ),
        );
        apply();
      },
      { passive: false },
    );

    // 드래그로 이동
    let drag = null;
    poster.addEventListener("pointerdown", (e) => {
      if (!url) return;
      if (e.target.closest && e.target.closest("button"))
        return; // 히어로의 버튼 클릭은 그대로 동작
      drag = { x: e.clientX, y: e.clientY };
      poster.setPointerCapture(e.pointerId);
      poster.classList.add("is-dragging");
    });
    poster.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const k = ratio();
      view.x += (e.clientX - drag.x) / k;
      view.y += (e.clientY - drag.y) / k;
      drag.x = e.clientX;
      drag.y = e.clientY;
      apply();
    });
    const endDrag = () => {
      drag = null;
      poster.classList.remove("is-dragging");
    };
    poster.addEventListener("pointerup", endDrag);
    poster.addEventListener("pointercancel", endDrag);
    poster.addEventListener("dblclick", () => {
      if (url) resetView();
    });

    imgLabel.append(imgBtnText, file);
    imgRow.append(imgLabel, del);
    imageField.append(imgCaption, imgRow);
    // 상태 저장 / 복원
    const get = () =>
      source
        ? { blob: source, s: view.s, x: view.x, y: view.y }
        : null;
    const set = (v) => {
      file.value = "";
      return load(v.blob, v);
    };
    return { field: imageField, clear, get, set };
  }

  groups.forEach((fields, name) => {
    const details = document.createElement("section");
    details.className = "group";
    const summary = document.createElement("h3");
    summary.className = "group__title";
    summary.textContent = name;
    const wrap = document.createElement("div");
    wrap.className = "fields";

    // 카드 그룹이면 이미지 추가 항목 삽입
    const cm = /^카드 (\d+)$/.exec(name);
    if (cm) {
      const poster =
        cards[cm[1] - 1].querySelector(".card__poster");
      const img = setupImage(poster, poster, "이미지");
      imageClears.push(img.clear);
      imageSlots.push({
        key: name + "/image",
        get: img.get,
        set: img.set,
        clear: img.clear,
      });
      wrap.appendChild(img.field);
    } else if (name === "작품 정보") {
      const hero = document.querySelector(".hero");
      const img = setupImage(
        hero,
        hero.querySelector(".hero__bg"),
        "헤더 이미지",
      );
      imageClears.push(img.clear);
      imageSlots.push({
        key: name + "/image",
        get: img.get,
        set: img.set,
        clear: img.clear,
      });
      wrap.appendChild(img.field);
    }

    fields.forEach((f) => {
      f.key = name + "/" + f.label; // 상태 저장용 고유 키
      // 관람 등급: 텍스트 입력 대신 선택 버튼 (ALL / 12 / 15 / 19 / 제한상영가)
      if (f.type === "rating") {
        const group = document.createElement("div");
        group.className = "rating-field";
        group.textContent = f.label;
        const list = document.createElement("div");
        list.className = "card-pick__list";
        const btns = RATINGS.map((o) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "sidebar__btn";
          btn.textContent = o;
          btn.dataset.v = o;
          btn.addEventListener("click", () => {
            f.input.value = o;
          });
          list.appendChild(btn);
          return btn;
        });
        // 값 설정 시 화면 문구와 선택 표시를 함께 갱신
        f.input = {
          _v: "",
          get value() {
            return this._v;
          },
          set value(v) {
            this._v = v;
            btns.forEach((b) =>
              b.setAttribute(
                "aria-pressed",
                String(b.dataset.v === v),
              ),
            );
            f.els.forEach((el) => {
              el.textContent = ratingText(v);
            });
          },
        };
        f.input.value = f.value;
        defaults.push(f);
        group.appendChild(list);
        wrap.appendChild(group);
        return;
      }
      const label = document.createElement("label");
      label.textContent = f.label;
      const input = document.createElement(
        f.type === "textarea" ? "textarea" : "input",
      );
      if (input.tagName === "INPUT") input.type = "text";
      input.value = f.value;
      if (f.prefix) input.placeholder = "출처 입력";
      if (f.rows) {
        input.rows = f.rows;
        input.style.minHeight = "0";
      }
      input.addEventListener("input", () => {
        // 줄 수 제한 (예: 제목은 최대 2줄)
        if (f.maxLines) {
          const lines = input.value.split("\n");
          if (lines.length > f.maxLines)
            input.value = lines
              .slice(0, f.maxLines)
              .join("\n");
        }
        f.els.forEach((el) => {
          el.textContent = show(f, input.value);
        });

        // 화면에 표시되는 줄 수 제한 (예: 줄거리는 최대 5줄)
        if (f.maxVisual) {
          const box = f.els[0].parentElement;
          const lineH = parseFloat(
            getComputedStyle(box).lineHeight,
          );
          let v = input.value;
          while (
            v.length &&
            box.offsetHeight > lineH * f.maxVisual + 1
          ) {
            v = v.slice(0, -1);
            f.els.forEach((el) => {
              el.textContent = v;
            });
          }
          if (v !== input.value) input.value = v;
        }
      });
      // 입력창 높이를 글자 수에 맞춰 자동 조절 (모든 글자가 보이도록)
      if (input.tagName === "TEXTAREA") {
        input.style.overflowY = "hidden";
        input.style.resize = "none";
        const autosize = () => {
          if (!input.offsetParent) return; // 숨겨진 탭은 표시될 때 다시 계산
          input.style.height = "auto";
          input.style.height =
            input.scrollHeight + 2 + "px";
        };
        input.addEventListener("input", autosize);
        autosizers.push(autosize);
      }
      f.input = input;
      defaults.push(f);
      label.appendChild(input);
      wrap.appendChild(label);
    });

    details.dataset.tab = cm ? "card" : "info";
    details.append(summary, wrap);
    body.appendChild(details);
  });

  // 카드 탭 맨 위: 1~6 중 하나를 골라 그 카드만 커진 상태로 표시
  const pick = document.createElement("div");
  pick.className = "card-pick";
  pick.dataset.tab = "card";
  const pickTitle = document.createElement("p");
  pickTitle.className = "card-pick__title";
  pickTitle.textContent = "선택된 카드 선택";
  const pickList = document.createElement("div");
  pickList.className = "card-pick__list";
  const pickBtns = [];
  const expand = (n) => {
    expandedN = n;
    cards.forEach((c, i) =>
      c.classList.toggle("is-expanded", i + 1 === n),
    );
    pickBtns.forEach((btn) =>
      btn.setAttribute(
        "aria-pressed",
        String(Number(btn.dataset.n) === n),
      ),
    );
  };
  [0, 1, 2, 3, 4, 5, 6].forEach((n) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sidebar__btn";
    btn.dataset.n = n;
    btn.textContent = n === 0 ? "없음" : String(n);
    btn.setAttribute("aria-pressed", String(n === 0));
    btn.addEventListener("click", () => expand(n));
    pickBtns.push(btn);
    pickList.appendChild(btn);
  });
  pick.append(pickTitle, pickList);
  body.prepend(pick);
  resetExpand = () => expand(0);

  // 세로 탭: 작품 정보 / 카드 전환
  const tabs = document.querySelectorAll(".tabBtn");
  function showTab(name) {
    tabs.forEach((t) =>
      t.setAttribute(
        "aria-selected",
        String(t.dataset.tab === name),
      ),
    );
    const list = Array.from(
      body.querySelectorAll(":scope > [data-tab]"),
    );
    list.forEach((d) => {
      d.hidden = d.dataset.tab !== name;
    });
    editor.querySelector(".sidebar__main").scrollTop = 0;
    runAutosize();
  }
  tabs.forEach((t) =>
    t.addEventListener("click", () =>
      showTab(t.dataset.tab),
    ),
  );
  showTab("info");

  // 초기화 (확인 모달)
  const modal = document.getElementById("resetModalOverlay");
  const doReset = () => {
    imageClears.forEach((c) => c());
    resetExpand();
    defaults.forEach((f) => {
      f.input.value = f.value;
      f.els.forEach((el) => {
        el.textContent = show(f, f.value);
      });
    });
    runAutosize();
  };
  document
    .getElementById("resetBtn")
    .addEventListener("click", () => {
      modal.classList.add("open");
    });
  document
    .getElementById("mNo")
    .addEventListener("click", () => {
      modal.classList.remove("open");
    });
  document
    .getElementById("mYes")
    .addEventListener("click", () => {
      doReset();
      modal.classList.remove("open");
    });

  // ===== 현재 상태 저장 / 불러오기 (브라우저 IndexedDB: 이미지 포함) =====
  const DB_NAME = "ott-home-editor";
  const STORE = "state";
  const STATE_KEY = "current";
  const saveBtn = document.getElementById("saveBtn");
  const savedAt = document.getElementById("savedAt");

  const openDb = () =>
    new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () =>
        req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  const dbRun = (mode, fn) =>
    openDb().then(
      (d) =>
        new Promise((resolve, reject) => {
          const tx = d.transaction(STORE, mode);
          const req = fn(tx.objectStore(STORE));
          tx.oncomplete = () => {
            d.close();
            resolve(req.result);
          };
          tx.onerror = tx.onabort = () => {
            d.close();
            reject(tx.error);
          };
        }),
    );

  const showSavedAt = (ts) => {
    savedAt.textContent =
      "마지막 저장: " +
      new Date(ts).toLocaleString("ko-KR");
  };

  const collectState = () => {
    const fields = {};
    defaults.forEach((f) => {
      fields[f.key] = f.input.value;
    });
    const images = {};
    imageSlots.forEach((slot) => {
      const v = slot.get();
      if (v) images[slot.key] = v;
    });
    return {
      version: 1,
      savedAt: Date.now(),
      fields,
      expanded: expandedN,
      images,
    };
  };

  const applyState = async (st) => {
    document.body.classList.add("no-anim");
    try {
      expand(st.expanded || 0);
      defaults.forEach((f) => {
        if (!st.fields || !(f.key in st.fields)) return;
        const v = st.fields[f.key];
        f.input.value = v;
        f.els.forEach((el) => {
          el.textContent = show(f, v);
        });
      });
      await Promise.all(
        imageSlots.map((slot) => {
          const v = st.images && st.images[slot.key];
          if (v) return slot.set(v);
          slot.clear();
          return null;
        }),
      );
      runAutosize();
    } finally {
      requestAnimationFrame(() =>
        document.body.classList.remove("no-anim"),
      );
    }
  };

  saveBtn.addEventListener("click", async () => {
    const label = saveBtn.textContent;
    saveBtn.disabled = true;
    try {
      const st = collectState();
      await dbRun("readwrite", (store) =>
        store.put(st, STATE_KEY),
      );
      showSavedAt(st.savedAt);
      saveBtn.textContent = "저장되었습니다";
      setTimeout(() => {
        saveBtn.textContent = label;
      }, 1500);
    } catch (err) {
      console.error("save failed:", err);
      alert(
        "상태 저장에 실패했습니다: " +
          ((err && err.message) || "알 수 없는 오류"),
      );
    } finally {
      saveBtn.disabled = false;
    }
  });

  // 페이지를 열 때 저장된 상태가 있으면 자동으로 복원
  dbRun("readonly", (store) => store.get(STATE_KEY))
    .then((st) => {
      if (st) {
        showSavedAt(st.savedAt);
        return applyState(st);
      }
    })
    .catch((err) =>
      console.warn(
        "저장된 상태를 불러오지 못했습니다.",
        err,
      ),
    );

  // 열기 / 닫기
  document
    .getElementById("closeBtn")
    .addEventListener("click", () => {
      editor.hidden = true;
      openBtn.hidden = false;
    });
  openBtn.addEventListener("click", () => {
    editor.hidden = false;
    openBtn.hidden = true;
    runAutosize();
  });
})();

// ===== 제목: 최대 1줄, 줄거리 가로폭을 넘으면 글자 크기 축소 =====
(function () {
  const title = document.getElementById("hero-title");
  const desc = document.querySelector(".hero__desc");
  const MAX = 6; // rem (기본 크기)
  const MIN = 2; // rem (최소 크기)
  const STEP = 0.125;

  function fitTitle() {
    let size = MAX;
    title.style.fontSize = size + "rem";
    while (size > MIN) {
      const limit = Math.min(
        title.clientWidth,
        desc.offsetWidth,
      ); // 줄거리 가로폭 이내
      if (title.scrollWidth <= limit + 1) break;
      size -= STEP;
      title.style.fontSize = size + "rem";
    }
  }

  new MutationObserver(fitTitle).observe(title, {
    childList: true,
    characterData: true,
    subtree: true,
  });
  fitTitle();
  if (document.fonts && document.fonts.ready)
    document.fonts.ready.then(fitTitle);
})();

// ===== 수정 화면 비율 유지 축소 (최대 100%) =====
(function () {
  const wrap = document.getElementById("stage-wrap");
  const stage = document.getElementById("stage");
  const editor = document.getElementById("sidebar");

  function fit() {
    const full = 1920; // 기준 가로 (120rem @ 16px)
    const fullH = 1200;
    const side = editor.hidden ? 0 : editor.offsetWidth;
    const scale = Math.min(
      1,
      (document.documentElement.clientWidth - side - 50) / full,
    );
    stage.style.setProperty("--scale", scale);
    wrap.style.width = full * scale + "px";
    wrap.style.height = fullH * scale + "px";
  }

  fit();
  window.addEventListener("resize", fit);
  document
    .getElementById("closeBtn")
    .addEventListener("click", fit);
  document
    .getElementById("openBtn")
    .addEventListener("click", fit);
})();

// ===== 이미지로 저장 (1920×1200 PNG) =====
(function () {
  const btn = document.getElementById("captureBtn");
  const stage = document.getElementById("stage");
  const OUT_W = 1920; // 120rem @ 16px
  const OUT_H = 1200; // 75rem @ 16px

  // --- 웹폰트 임베드: 화면에 쓰인 글자가 들어 있는 Pretendard 서브셋만 골라 data URL로 변환 ---
  const fontData = new Map(); // url -> data URL (재사용)
  let fontFaces = null;

  const blobToDataUrl = (blob) =>
    new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(blob);
    });

  async function loadFontFaces() {
    if (fontFaces) return fontFaces;
    const link = document.querySelector(
      'link[href*="pretendard" i]',
    );
    if (!link) return (fontFaces = []);
    const css = await (await fetch(link.href)).text();
    fontFaces = (css.match(/@font-face\s*{[^}]*}/g) || [])
      .map((block) => {
        const prop = (name) => {
          const m = new RegExp(
            name + "\\s*:\\s*([^;}]+)",
            "i",
          ).exec(block);
          return m ? m[1].trim() : "";
        };
        const src = /url\(\s*['"]?([^'")]+)['"]?\s*\)/.exec(
          block,
        );
        const fmt = /format\(([^)]+)\)/.exec(block);
        return {
          family: prop("font-family"),
          style: prop("font-style"),
          weight: prop("font-weight"),
          range: prop("unicode-range"),
          format: fmt ? fmt[1].trim() : "",
          url: src ? new URL(src[1], link.href).href : "",
        };
      })
      .filter((f) => f.url);
    return fontFaces;
  }

  function inRange(cp, range) {
    return range.split(",").some((tok) => {
      const t = tok.trim().replace(/^U\+/i, "");
      if (t.includes("?"))
        return (
          cp >= parseInt(t.replace(/\?/g, "0"), 16) &&
          cp <= parseInt(t.replace(/\?/g, "F"), 16)
        );
      const [a, b] = t.split("-");
      const lo = parseInt(a, 16);
      const hi = b ? parseInt(b, 16) : lo;
      return cp >= lo && cp <= hi;
    });
  }

  async function buildFontEmbedCSS() {
    const faces = await loadFontFaces();
    const cps = Array.from(
      new Set(
        Array.from(stage.textContent).map((c) =>
          c.codePointAt(0),
        ),
      ),
    );
    const need = faces.filter(
      (f) =>
        !f.range || cps.some((cp) => inRange(cp, f.range)),
    );
    const parts = await Promise.all(
      need.map(async (f) => {
        if (!fontData.has(f.url)) {
          const res = await fetch(f.url);
          fontData.set(
            f.url,
            await blobToDataUrl(await res.blob()),
          );
        }
        return (
          "@font-face{font-family:" +
          f.family +
          ";font-style:" +
          (f.style || "normal") +
          ";font-weight:" +
          (f.weight || "400") +
          ";src:url(" +
          fontData.get(f.url) +
          ")" +
          (f.format ? " format(" + f.format + ")" : "") +
          ";" +
          (f.range
            ? "unicode-range:" + f.range + ";"
            : "") +
          "}"
        );
      }),
    );
    return parts.join("\n");
  }

  function buildFilename() {
    const clean = (t) =>
      (t || "").replace(/[\\/:*?"<>|\r\n]+/g, "").trim();
    return (
      [
        "OTT 홈",
        clean(
          document.getElementById("hero-title").textContent,
        ),
      ]
        .filter(Boolean)
        .join(" ") + ".png"
    );
  }

  btn.addEventListener("click", async () => {
    if (!window.htmlToImage) {
      alert(
        "html-to-image 라이브러리를 불러오지 못했습니다. 네트워크 연결을 확인해주세요.",
      );
      return;
    }
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = "이미지 만드는 중…";
    try {
      if (
        document.activeElement &&
        document.activeElement.blur
      )
        document.activeElement.blur(); // 포커스 테두리 제거
      if (document.fonts && document.fonts.ready)
        await document.fonts.ready;

      let fontEmbedCSS = "";
      try {
        fontEmbedCSS = await buildFontEmbedCSS();
      } catch (e) {
        console.warn(
          "웹폰트 임베드 실패: 시스템 글꼴로 저장됩니다.",
          e,
        );
      }

      const blob = await window.htmlToImage.toBlob(stage, {
        width: OUT_W,
        height: OUT_H,
        pixelRatio: 1,
        skipFonts: true,
        fontEmbedCSS,
        backgroundColor: document.body.classList.contains(
          "light",
        )
          ? "#ffffff"
          : "#141414",
        style: {
          transform: "none",
          transformOrigin: "0 0",
        }, // 화면 축소 비율(--scale) 무시하고 원본 크기로 저장
        filter: (node) => node.tagName !== "SCRIPT",
      });
      if (!blob)
        throw new Error("이미지를 만들지 못했습니다.");

      const a = document.createElement("a");
      const href = URL.createObjectURL(blob);
      a.href = href;
      a.download = buildFilename();
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 10000);
    } catch (err) {
      console.error("capture failed:", err);
      alert(
        "이미지 저장에 실패했습니다: " +
          ((err && err.message) || "알 수 없는 오류") +
          "\n콘솔 로그를 확인해주세요.",
      );
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  });
})();

// 히어로 점 표시 전환
const dots = document.querySelectorAll(
  ".hero__dots button",
);
dots.forEach((dot) => {
  dot.addEventListener("click", () => {
    dots.forEach((d) => {
      d.classList.remove("is-active");
      d.removeAttribute("aria-selected");
    });
    dot.classList.add("is-active");
    dot.setAttribute("aria-selected", "true");
  });
});

// ===== 화이트 / 다크 모드 전환 =====
(function () {
  const btn = document.getElementById("themeBtn");
  const KEY = "ott-home-theme";

  function apply(light) {
    document.body.classList.toggle("light", light);
    const next = light
      ? "다크 모드로 전환"
      : "화이트 모드로 전환";
    btn.setAttribute("aria-label", next);
    btn.title = next;
    btn.setAttribute("aria-pressed", String(light));
  }

  let saved = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch (e) {
    /* 저장소 사용 불가 */
  }
  apply(saved === "light");

  btn.addEventListener("click", () => {
    const light =
      !document.body.classList.contains("light");
    apply(light);
    try {
      localStorage.setItem(KEY, light ? "light" : "dark");
    } catch (e) {
      /* 저장소 사용 불가 */
    }
  });
})();
