(() => {
  "use strict";

  const STORE = window.AMO_STORE || {};
  const CATALOG = Array.isArray(window.AMO_CATALOG) ? window.AMO_CATALOG : [];
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const CATEGORY_META = [
    { key: "necklaces", label: "Necklaces", sub: "Chains, chokers & lariats" },
    { key: "bracelets", label: "Bracelets", sub: "Stacking chains & pearls" },
    { key: "anklets", label: "Anklets", sub: "Restocking · SoHo Edit" },
    { key: "earrings", label: "Earrings", sub: "Huggies, cuffs & drops" },
    { key: "rings", label: "Rings", sub: "Restocking · Atelier Bands" },
  ];

  const SWATCH_COLORS = {
    gold: "#cfb06a",
    silver: "#c7cbd1",
    emerald: "#1e6b47",
    "green stone": "#1e6b47",
    turquoise: "#2da6ad",
    "blue sapphire": "#214e8a",
    red: "#b93b33",
    coral: "#d96b52",
    "baby pink light": "#e9bac7",
    black: "#1f1d1b",
    "black onxy": "#1f1d1b",
    white: "#f3f1ec",
    "clear stone": "#eef1f4",
  };

  const state = {
    category: "all",
    stockFilter: "all",
    sort: "featured",
    search: "",
    bag: loadJSON("amo_bag_v1", []),
    wishlist: loadJSON("amo_wishlist_v1", []),
    selectedVariants: {},
    modalProduct: null,
    modalQty: 1,
    toastTimer: null,
  };

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore storage failures
    }
  }

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

  function formatMoney(n) {
    return `$${Number(n || 0).toFixed(2)}`;
  }

  function safeUrl(path) {
    return encodeURI(path);
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function defaultVariantsFor(product) {
    const picked = {};
    (product.variants || []).forEach((g) => {
      if (g.options && g.options.length) {
        picked[g.label] = g.options[0];
      }
    });
    return picked;
  }

  function getSelectedVariant(product) {
    if (!state.selectedVariants[product.id]) {
      state.selectedVariants[product.id] = defaultVariantsFor(product);
    }
    return state.selectedVariants[product.id];
  }

  function variantSummary(variantObj) {
    const entries = Object.entries(variantObj || {});
    if (!entries.length) return "Standard";
    return entries.map(([k, v]) => `${k}: ${v}`).join(" · ");
  }

  function atelierSvgFor(category) {
    if (category === "rings") {
      return `<svg viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="32" cy="36" rx="18" ry="12"/><ellipse cx="32" cy="34" rx="14" ry="8"/><path d="M26 23l6-7 6 7-6 5-6-5Z"/></svg>`;
    }
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M12 24c8 18 32 18 40 0"/><circle cx="32" cy="37" r="3"/><circle cx="21" cy="33" r="1.5"/><circle cx="43" cy="33" r="1.5"/></svg>`;
  }

  function updateNyStoreStatus() {
    const el = $("#nyStatusText");
    if (!el) return;
    try {
      const nyHour = Number(
        new Intl.DateTimeFormat("en-US", {
          timeZone: "America/New_York",
          hour: "numeric",
          hour12: false,
        }).format(new Date())
      );
      if (nyHour >= 11 && nyHour < 19) {
        el.textContent = "Open now until 7 PM ET";
      } else {
        el.textContent = "Open daily 11 AM – 7 PM ET";
      }
    } catch {
      el.textContent = "Open daily 11 AM – 7 PM";
    }
  }

  function showToast(msg) {
    const toast = $("#toast");
    if (!toast) return;
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(state.toastTimer);
    if (window.anime && !reducedMotion) {
      window.anime.animate(toast, {
        opacity: [0, 1],
        translateY: [10, 0],
        duration: 240,
        ease: "outCubic",
      });
    }
    state.toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 2600);
  }

  /* ------------------------------------------------------------------------
     Hero Film Switcher & Featured Curated Rail
     ------------------------------------------------------------------------ */
  function initHero() {
    const videos = STORE.heroVideos || [];
    const videoEl = $("#heroVideo");
    const filmNameEl = $("#heroFilmName");
    const idxEl = $(".video-meta .mono-idx");
    const buttons = $$(".film-btn");

    buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.film);
        const item = videos[idx];
        if (!item || !videoEl) return;
        buttons.forEach((b) => b.classList.toggle("is-active", b === btn));
        videoEl.src = safeUrl(item.src);
        videoEl.play().catch(() => {});
        if (filmNameEl) filmNameEl.textContent = item.label.replace(/^Film \d+\s+—\s+/, "");
        if (idxEl) idxEl.textContent = `LOOK 0${idx + 1}`;
      });
    });

    $("#heroLookTrigger")?.addEventListener("click", () => {
      setCategory("necklaces", true);
    });

    renderFeaturedRail();
  }

  function renderFeaturedRail() {
    const rail = $("#featuredRailList");
    if (!rail) return;
    const targetIds = [
      "three-layer-necklaces",
      "lariat-lace-necklace",
      "aura-pearl-chain",
      "little-clover-bracelet",
    ];
    const picks = targetIds
      .map((id) => CATALOG.find((p) => p.id === id))
      .filter(Boolean);

    rail.innerHTML = picks
      .map(
        (p) => `
        <div class="rail-item" data-id="${escapeHtml(p.id)}">
          <button class="rail-thumb" data-open="${escapeHtml(p.id)}" aria-label="View ${escapeHtml(p.title)}">
            <img src="${safeUrl(p.images[0])}" alt="${escapeHtml(p.title)}" loading="lazy">
          </button>
          <div class="rail-meta">
            <button data-open="${escapeHtml(p.id)}" style="text-align:left;width:100%">
              <h3>${escapeHtml(p.title)}</h3>
              <span>${formatMoney(p.price)}</span>
            </button>
          </div>
          <button class="rail-add" data-quick-add="${escapeHtml(p.id)}" aria-label="Add ${escapeHtml(p.title)} to bag">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
          </button>
        </div>`
      )
      .join("");
  }

  /* ------------------------------------------------------------------------
     Category Showcase Strip
     ------------------------------------------------------------------------ */
  function renderCategoryStrip() {
    const grid = $("#categoryGrid");
    if (!grid) return;

    const previewImgByCat = {
      necklaces: "assets/Necklace/Herringbone Necklace - 2MM/image_82a2dd38-1bcb-439e-8f19-9b5d526f28e1_3000x.avif",
      bracelets: "assets/Bracelet/Little clover bracelet/IMG-8987_3000x.avif",
      earrings: "assets/earring/Aura Pearl Chain/IMG-1263_3000x.avif",
    };

    grid.innerHTML = CATEGORY_META.map((cat) => {
      const count = CATALOG.filter((p) => p.category === cat.key).length;
      const imgPath = previewImgByCat[cat.key];
      const mediaHtml = imgPath
        ? `<img src="${safeUrl(imgPath)}" alt="${escapeHtml(cat.label)}" loading="lazy">`
        : `<div class="card-atelier-placeholder">${atelierSvgFor(cat.key)}<span>${escapeHtml(cat.sub)}</span></div>`;

      return `
        <button class="cat-card" data-cat-jump="${cat.key}">
          <div class="cat-card-media">${mediaHtml}</div>
          <div class="cat-card-body">
            <h3>${escapeHtml(cat.label)}</h3>
            <span>${count} ${count === 1 ? "piece" : "pieces"}</span>
          </div>
        </button>`;
    }).join("");
  }

  /* ------------------------------------------------------------------------
     Catalog Filtering, Rendering & Swatches
     ------------------------------------------------------------------------ */
  function getFilteredProducts() {
    const q = state.search.trim().toLowerCase();
    let list = CATALOG.filter((p) => {
      if (state.category !== "all" && p.category !== state.category) return false;
      if (state.stockFilter === "instock" && p.outOfStock) return false;
      if (state.stockFilter === "outofstock" && !p.outOfStock) return false;
      if (q) {
        const hay = `${p.title} ${p.category} ${p.material} ${p.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (state.sort === "price-asc") {
      list = [...list].sort((a, b) => a.price - b.price);
    } else if (state.sort === "price-desc") {
      list = [...list].sort((a, b) => b.price - a.price);
    } else if (state.sort === "name-asc") {
      list = [...list].sort((a, b) => a.title.localeCompare(b.title));
    }
    return list;
  }

  function renderCatalog(animateCards = false) {
    const grid = $("#productGrid");
    const emptyEl = $("#emptyState");
    const countEl = $("#catalogCountLabel");
    if (!grid) return;

    const list = getFilteredProducts();
    if (countEl) {
      countEl.textContent = `(${list.length})`;
    }

    // Update tab & nav active states
    $$(".cat-tab").forEach((tab) => {
      const active = tab.dataset.cat === state.category;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    $$(".nav-cat").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.cat === state.category);
    });
    $$(".filter-chip").forEach((chip) => {
      chip.classList.toggle("is-active", chip.dataset.stock === state.stockFilter);
    });

    if (!list.length) {
      grid.innerHTML = "";
      if (emptyEl) emptyEl.hidden = false;
      return;
    }
    if (emptyEl) emptyEl.hidden = true;

    grid.innerHTML = list.map((p) => renderProductCard(p)).join("");

    if (animateCards && window.anime && !reducedMotion) {
      window.anime.animate($$(".product-card", grid).slice(0, 12), {
        opacity: [0, 1],
        translateY: [10, 0],
        duration: 340,
        delay: window.anime.stagger(35),
        ease: "outCubic",
      });
    }
  }

  function renderProductCard(p) {
    const isFav = state.wishlist.includes(p.id);
    const selected = getSelectedVariant(p);
    const hasAlt = p.images && p.images.length > 1;

    const mediaHtml = p.images && p.images.length
      ? `
        <img src="${safeUrl(p.images[0])}" alt="${escapeHtml(p.title)}" loading="lazy">
        ${hasAlt ? `<img class="img-secondary" src="${safeUrl(p.images[1])}" alt="" loading="lazy">` : ""}
      `
      : `
        <div class="card-atelier-placeholder">
          ${atelierSvgFor(p.category)}
          <span>Restocking at 6 Prince St</span>
        </div>
      `;

    let badgeHtml = "";
    if (p.outOfStock) {
      badgeHtml = `<span class="stock-badge is-oos">Out of Stock</span>`;
    } else if (p.stock <= 2) {
      badgeHtml = `<span class="stock-badge is-low">Only ${p.stock} left</span>`;
    }

    const firstVariantGroup = (p.variants || [])[0];
    let swatchHtml = "";
    if (firstVariantGroup && firstVariantGroup.options.length) {
      const currentVal = selected[firstVariantGroup.label] || firstVariantGroup.options[0];
      swatchHtml = `<div class="card-swatches">${firstVariantGroup.options
        .map((opt) => {
          const hex = SWATCH_COLORS[opt.toLowerCase()];
          const isSel = opt === currentVal;
          if (hex) {
            return `<button class="swatch-dot ${isSel ? "is-selected" : ""}" style="background:${hex}" data-card-variant="${escapeHtml(p.id)}" data-vgroup="${escapeHtml(firstVariantGroup.label)}" data-vval="${escapeHtml(opt)}" title="${escapeHtml(opt)}" aria-label="${escapeHtml(opt)}"></button>`;
          }
          return `<button class="swatch-text-chip ${isSel ? "is-selected" : ""}" data-card-variant="${escapeHtml(p.id)}" data-vgroup="${escapeHtml(firstVariantGroup.label)}" data-vval="${escapeHtml(opt)}">${escapeHtml(opt)}</button>`;
        })
        .join("")}</div>`;
    }

    const actionHtml = p.outOfStock
      ? `<button class="card-action-btn is-notify" data-notify="${escapeHtml(p.id)}">Notify Me</button>`
      : `<button class="card-action-btn" data-quick-add="${escapeHtml(p.id)}">Add to Bag</button>`;

    return `
      <article class="product-card" data-id="${escapeHtml(p.id)}">
        <div class="card-media ${hasAlt ? "has-alt" : ""}" data-open="${escapeHtml(p.id)}">
          ${mediaHtml}
          <div class="card-badges">${badgeHtml}</div>
          <button class="card-fav-btn" data-fav="${escapeHtml(p.id)}" aria-pressed="${isFav}" aria-label="Save ${escapeHtml(p.title)}">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5S3.5 15.2 3.5 9.2A4.7 4.7 0 0 1 12 6.5a4.7 4.7 0 0 1 8.5 2.7c0 6-8.5 11.3-8.5 11.3Z"/></svg>
          </button>
        </div>
        <div class="card-body">
          <div class="card-cat-row">
            <span>${escapeHtml(p.category.charAt(0).toUpperCase() + p.category.slice(1))}</span>
            ${p.notes && p.notes.length ? `<span>${escapeHtml(p.notes[0].slice(0, 26))}</span>` : ""}
          </div>
          <h3 class="card-title" data-open="${escapeHtml(p.id)}">${escapeHtml(p.title)}</h3>
          ${swatchHtml}
          <div class="card-foot">
            <span class="card-price">${formatMoney(p.price)}</span>
            ${actionHtml}
          </div>
        </div>
      </article>
    `;
  }

  function setCategory(cat, scrollToCatalog = false) {
    state.category = cat;
    renderCatalog(true);
    if (scrollToCatalog) {
      $("#catalog")?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
    }
  }

  /* ------------------------------------------------------------------------
     Product Detail Quick-View Modal
     ------------------------------------------------------------------------ */
  function openProductModal(productId) {
    const product = CATALOG.find((p) => p.id === productId);
    if (!product) return;

    state.modalProduct = product;
    state.modalQty = 1;
    const selected = getSelectedVariant(product);

    $("#modalCategory").textContent = product.category;
    $("#modalTitle").textContent = product.title;
    $("#modalPrice").textContent = `${formatMoney(product.price)} USD`;
    $("#modalInstallment").textContent = product.installment ? `Zero interest · ${product.installment}` : "";

    const badge = $("#modalStockBadge");
    if (product.outOfStock) {
      badge.className = "stock-badge is-oos";
      badge.textContent = "Out of Stock";
    } else if (product.stock <= 2) {
      badge.className = "stock-badge is-low";
      badge.textContent = `Hurry, only ${product.stock} left`;
    } else {
      badge.className = "stock-badge is-low";
      badge.textContent = `In Stock (${product.stock} available)`;
    }

    // Gallery
    const mainWrap = $("#modalMainMedia");
    const thumbsWrap = $("#modalThumbs");
    const mediaItems = [
      ...(product.images || []).map((src) => ({ type: "image", src })),
      ...(product.videos || []).map((src) => ({ type: "video", src })),
    ];

    function setMainMedia(item) {
      if (!item) {
        mainWrap.innerHTML = `<div class="card-atelier-placeholder">${atelierSvgFor(product.category)}<span>Restocking at 6 Prince St</span></div>`;
        return;
      }
      if (item.type === "video") {
        mainWrap.innerHTML = `<video src="${safeUrl(item.src)}" controls autoplay muted loop playsinline></video>`;
      } else {
        mainWrap.innerHTML = `<img src="${safeUrl(item.src)}" alt="${escapeHtml(product.title)}">`;
      }
    }

    setMainMedia(mediaItems[0]);

    if (mediaItems.length > 1) {
      thumbsWrap.innerHTML = mediaItems
        .map((m, i) => {
          const thumbContent =
            m.type === "video"
              ? `<span style="font-size:11px;font-weight:600;display:grid;place-items:center;height:100%">FILM</span>`
              : `<img src="${safeUrl(m.src)}" alt="">`;
          return `<button class="modal-thumb-btn ${i === 0 ? "is-active" : ""}" data-media-idx="${i}" aria-label="View media ${i + 1}">${thumbContent}</button>`;
        })
        .join("");

      $$(".modal-thumb-btn", thumbsWrap).forEach((btn) => {
        btn.addEventListener("click", () => {
          $$(".modal-thumb-btn", thumbsWrap).forEach((b) => b.classList.remove("is-active"));
          btn.classList.add("is-active");
          setMainMedia(mediaItems[Number(btn.dataset.mediaIdx)]);
        });
      });
    } else {
      thumbsWrap.innerHTML = "";
    }

    // Variants
    const variantsWrap = $("#modalVariants");
    variantsWrap.innerHTML = (product.variants || [])
      .map(
        (g) => `
        <div>
          <span class="variant-group-label">${escapeHtml(g.label)}: <strong>${escapeHtml(selected[g.label] || g.options[0])}</strong></span>
          <div class="variant-options">
            ${g.options
              .map(
                (opt) => `
                <button class="variant-pill ${opt === selected[g.label] ? "is-selected" : ""}" data-modal-vgroup="${escapeHtml(g.label)}" data-modal-vval="${escapeHtml(opt)}">${escapeHtml(opt)}</button>`
              )
              .join("")}
          </div>
        </div>`
      )
      .join("");

    $$("[data-modal-vgroup]", variantsWrap).forEach((btn) => {
      btn.addEventListener("click", () => {
        selected[btn.dataset.modalVgroup] = btn.dataset.modalVval;
        openProductModal(product.id);
      });
    });

    // Notes, Description & Specs
    const noteEl = $("#modalNote");
    if (product.notes && product.notes.length) {
      noteEl.hidden = false;
      noteEl.textContent = product.notes.join(" · ");
    } else {
      noteEl.hidden = true;
    }

    $("#modalDesc").textContent = product.description || "";
    $("#modalMaterial").textContent = product.material || "Crafted in hypoallergenic, non-tarnishing metals.";
    $("#modalSpecList").innerHTML = (product.specs || [])
      .map((s) => `<li>• ${escapeHtml(s)}</li>`)
      .join("");

    // Actions
    const actionsWrap = $("#modalActions");
    if (product.outOfStock) {
      actionsWrap.innerHTML = `
        <button class="btn-primary full-width" id="modalNotifyBtn">Notify Me When Restocked</button>
      `;
      $("#modalNotifyBtn")?.addEventListener("click", () => {
        closeProductModal();
        openNotifyModal(product.id);
      });
    } else {
      actionsWrap.innerHTML = `
        <div class="qty-stepper" aria-label="Quantity">
          <button type="button" id="modalQtyDec" aria-label="Decrease quantity">−</button>
          <span id="modalQtyVal">${state.modalQty}</span>
          <button type="button" id="modalQtyInc" aria-label="Increase quantity">+</button>
        </div>
        <button class="btn-primary" style="flex:1" id="modalAddToBagBtn">Add to Bag — ${formatMoney(product.price * state.modalQty)}</button>
      `;

      $("#modalQtyDec")?.addEventListener("click", () => {
        if (state.modalQty > 1) {
          state.modalQty--;
          $("#modalQtyVal").textContent = state.modalQty;
          $("#modalAddToBagBtn").textContent = `Add to Bag — ${formatMoney(product.price * state.modalQty)}`;
        }
      });
      $("#modalQtyInc")?.addEventListener("click", () => {
        if (state.modalQty < product.stock) {
          state.modalQty++;
          $("#modalQtyVal").textContent = state.modalQty;
          $("#modalAddToBagBtn").textContent = `Add to Bag — ${formatMoney(product.price * state.modalQty)}`;
        } else {
          showToast(`Only ${product.stock} available in stock`);
        }
      });
      $("#modalAddToBagBtn")?.addEventListener("click", () => {
        addToBag(product.id, state.modalQty);
        closeProductModal();
        openDrawer("#bagDrawer");
      });
    }

    $("#productModalBackdrop").hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeProductModal() {
    const bd = $("#productModalBackdrop");
    if (bd) bd.hidden = true;
    const vid = $("#modalMainMedia video");
    if (vid) vid.pause();
    document.body.style.overflow = "";
  }

  /* ------------------------------------------------------------------------
     Shopping Bag & Wishlist
     ------------------------------------------------------------------------ */
  function addToBag(productId, qty = 1) {
    const product = CATALOG.find((p) => p.id === productId);
    if (!product || product.outOfStock) return;
    const variantStr = variantSummary(getSelectedVariant(product));
    const existing = state.bag.find((item) => item.id === productId && item.variant === variantStr);
    if (existing) {
      existing.qty = Math.min(product.stock, existing.qty + qty);
    } else {
      state.bag.push({
        id: product.id,
        title: product.title,
        price: product.price,
        image: product.images[0] || "",
        variant: variantStr,
        qty: Math.min(product.stock, qty),
        maxStock: product.stock,
      });
    }
    saveJSON("amo_bag_v1", state.bag);
    renderBag();
    showToast(`${product.title} added to bag`);
  }

  function toggleWishlist(productId) {
    const idx = state.wishlist.indexOf(productId);
    if (idx >= 0) {
      state.wishlist.splice(idx, 1);
      showToast("Removed from saved pieces");
    } else {
      state.wishlist.push(productId);
      showToast("Saved to your wishlist");
    }
    saveJSON("amo_wishlist_v1", state.wishlist);
    renderWishlist();
    renderCatalog(false);
  }

  function renderBag() {
    const count = state.bag.reduce((sum, item) => sum + item.qty, 0);
    const subtotal = state.bag.reduce((sum, item) => sum + item.price * item.qty, 0);
    $("#bagCount").textContent = count;
    $("#bagDrawerCount").textContent = count;
    $("#bagSubtotal").textContent = `${formatMoney(subtotal)} USD`;

    const freeThresh = 75;
    const remaining = Math.max(0, freeThresh - subtotal);
    const pct = Math.min(100, (subtotal / freeThresh) * 100);
    $("#shippingMeterFill").style.width = `${pct}%`;
    $("#shippingProgressText").textContent =
      remaining === 0
        ? "Your order qualifies for complimentary US shipping"
        : `Add ${formatMoney(remaining)} for complimentary US shipping`;

    const body = $("#bagItemsBody");
    const foot = $("#bagFooter");
    if (!state.bag.length) {
      body.innerHTML = `<div class="empty-state"><p>Your AMO NYC bag is currently empty.</p><button class="btn-secondary" id="bagBrowseBtn">Browse Jewelry</button></div>`;
      if (foot) foot.hidden = true;
      $("#bagBrowseBtn")?.addEventListener("click", () => {
        closeAllDrawers();
        setCategory("all", true);
      });
      return;
    }

    if (foot) foot.hidden = false;
    body.innerHTML = state.bag
      .map(
        (item, idx) => `
        <div class="bag-item">
          <img src="${safeUrl(item.image)}" alt="${escapeHtml(item.title)}">
          <div class="bag-item-info">
            <h3>${escapeHtml(item.title)}</h3>
            <p class="bag-item-variant">${escapeHtml(item.variant)}</p>
            <div class="bag-item-row">
              <div class="qty-stepper">
                <button data-bag-dec="${idx}" aria-label="Decrease quantity">−</button>
                <span>${item.qty}</span>
                <button data-bag-inc="${idx}" aria-label="Increase quantity">+</button>
              </div>
              <strong>${formatMoney(item.price * item.qty)}</strong>
              <button class="text-btn" data-bag-del="${idx}" aria-label="Remove item">Remove</button>
            </div>
          </div>
        </div>`
      )
      .join("");
  }

  function renderWishlist() {
    $("#wishlistCount").textContent = state.wishlist.length;
    $("#wishlistDrawerCount").textContent = state.wishlist.length;
    const body = $("#wishlistBody");
    if (!body) return;

    const items = state.wishlist.map((id) => CATALOG.find((p) => p.id === id)).filter(Boolean);
    if (!items.length) {
      body.innerHTML = `<div class="empty-state"><p>No saved pieces yet. Tap the heart icon on any piece to save it here.</p></div>`;
      return;
    }

    body.innerHTML = items
      .map(
        (p) => `
        <div class="bag-item">
          ${p.images[0] ? `<img src="${safeUrl(p.images[0])}" alt="${escapeHtml(p.title)}">` : `<div style="width:72px;height:72px;background:var(--surface-alt);border-radius:8px;display:grid;place-items:center">${atelierSvgFor(p.category)}</div>`}
          <div class="bag-item-info">
            <h3>${escapeHtml(p.title)}</h3>
            <p class="bag-item-variant">${formatMoney(p.price)} · ${p.outOfStock ? "Out of Stock" : "In Stock"}</p>
            <div class="bag-item-row">
              ${
                p.outOfStock
                  ? `<button class="card-action-btn is-notify" data-notify="${escapeHtml(p.id)}">Notify Me</button>`
                  : `<button class="card-action-btn" data-quick-add="${escapeHtml(p.id)}">Move to Bag</button>`
              }
              <button class="text-btn" data-fav="${escapeHtml(p.id)}">Remove</button>
            </div>
          </div>
        </div>`
      )
      .join("");
  }

  /* ------------------------------------------------------------------------
     Drawers, Help & Notify Modals
     ------------------------------------------------------------------------ */
  function openDrawer(selector) {
    closeAllDrawers(false);
    const el = $(selector);
    const bd = $("#drawerBackdrop");
    if (!el || !bd) return;
    bd.hidden = false;
    el.hidden = false;
    document.body.style.overflow = "hidden";
    if (window.anime && !reducedMotion) {
      const fromX = el.classList.contains("drawer-left") ? -32 : 32;
      window.anime.animate(el, {
        translateX: [fromX, 0],
        opacity: [0.6, 1],
        duration: 260,
        ease: "outCubic",
      });
    }
  }

  function closeAllDrawers(restoreScroll = true) {
    ["#bagDrawer", "#wishlistDrawer", "#mobileDrawer"].forEach((s) => {
      const d = $(s);
      if (d) d.hidden = true;
    });
    const bd = $("#drawerBackdrop");
    if (bd) bd.hidden = true;
    $("#mobileMenuOpen")?.setAttribute("aria-expanded", "false");
    if (restoreScroll) document.body.style.overflow = "";
  }

  function openNotifyModal(productId) {
    const p = CATALOG.find((x) => x.id === productId);
    if (!p) return;
    $("#notifyItemName").textContent = `${p.title} (${formatMoney(p.price)} USD)`;
    $("#notifyStatus").textContent = "";
    $("#notifyEmailInput").value = "";
    $("#notifyModalBackdrop").hidden = false;
    document.body.style.overflow = "hidden";
  }

  function openHelpModal(topic = "delivery") {
    const content = {
      delivery: `
        <h2 id="helpModalTitle">Delivery &amp; Returns</h2>
        <p><strong>Same-Day SoHo Pickup:</strong> Select complimentary pickup at checkout to collect your order from our boutique at <strong>6 Prince Street, New York, NY 10012</strong> (open daily 11 AM – 7 PM).</p>
        <p><strong>US Shipping:</strong> Orders over $75 ship free. Standard tracked dispatch leaves our New York studio within 1–2 business days.</p>
        <p><strong>Returns &amp; Exchanges:</strong> Unworn pieces in original AMO NYC packaging may be returned or exchanged within 14 days of delivery or in-store at 6 Prince Street.</p>
      `,
      care: `
        <h2 id="helpModalTitle">Jewelry Care</h2>
        <p><strong>18k Gold Vermeil (2.5 Microns) &amp; .925 Sterling Silver:</strong> Our pieces are built over an authentic .925 sterling silver core—hypoallergenic, nickel-free, and engineered not to turn skin green.</p>
        <p><strong>Daily Wear:</strong> Avoid direct contact with harsh perfumes, lotions, and chlorinated pools. Gently wipe chains, pearls, and cubic zirconia stones with a soft dry microfiber cloth after wear and store flat in a dry pouch.</p>
      `,
      sizing: `
        <h2 id="helpModalTitle">Ring Sizing Guide</h2>
        <p>Wrap a non-stretch strip of paper or thread snugly around the base of your finger, mark the overlap, and measure the length in millimeters against the circumference column below.</p>
        <table class="sizing-table">
          <thead>
            <tr><th>US Size</th><th>Inner Diameter</th><th>Circumference</th></tr>
          </thead>
          <tbody>
            <tr><td>5</td><td>15.7 mm</td><td>49.3 mm</td></tr>
            <tr><td>6</td><td>16.5 mm</td><td>51.9 mm</td></tr>
            <tr><td>7</td><td>17.3 mm</td><td>54.4 mm</td></tr>
            <tr><td>8</td><td>18.1 mm</td><td>57.0 mm</td></tr>
            <tr><td>9</td><td>18.9 mm</td><td>59.5 mm</td></tr>
          </tbody>
        </table>
      `,
    };

    $$(".help-tab").forEach((tab) => {
      tab.classList.toggle("is-active", tab.dataset.helpTab === topic);
    });
    $("#helpModalContent").innerHTML = content[topic] || content.delivery;
    $("#helpModalBackdrop").hidden = false;
    document.body.style.overflow = "hidden";
  }

  /* ------------------------------------------------------------------------
     Motion Choreography (Anime.js v4)
     ------------------------------------------------------------------------ */
  function initMotion() {
    if (!window.anime || reducedMotion) return;

    // Subtle transform-only settle on copy blocks; never hide hero-stage at opacity 0
    const heroCopyItems = $$(".hero-copy .hero-anim");
    if (heroCopyItems.length) {
      window.anime.animate(heroCopyItems, {
        translateY: [10, 0],
        duration: 420,
        delay: window.anime.stagger(55),
        ease: "outCubic",
      });
    }
  }

  /* ------------------------------------------------------------------------
     Global Event Delegation & Listeners
     ------------------------------------------------------------------------ */
  function bindEvents() {
    window.addEventListener(
      "scroll",
      () => {
        $("#siteHeader")?.classList.toggle("is-scrolled", window.scrollY > 24);
      },
      { passive: true }
    );

    document.addEventListener("click", (e) => {
      const target = e.target;

      // Category tabs / nav / footer / category cards
      const catEl = target.closest("[data-cat], [data-cat-jump]");
      if (catEl) {
        const cat = catEl.dataset.cat || catEl.dataset.catJump;
        const shouldScroll = !catEl.classList.contains("cat-tab");
        closeAllDrawers();
        setCategory(cat, shouldScroll);
        return;
      }

      // Stock filter pills
      const stockBtn = target.closest("[data-stock]");
      if (stockBtn) {
        state.stockFilter = stockBtn.dataset.stock;
        renderCatalog(true);
        return;
      }

      // Card swatch selection
      const swatchBtn = target.closest("[data-card-variant]");
      if (swatchBtn) {
        const pid = swatchBtn.dataset.cardVariant;
        const product = CATALOG.find((p) => p.id === pid);
        if (product) {
          const picked = getSelectedVariant(product);
          picked[swatchBtn.dataset.vgroup] = swatchBtn.dataset.vval;
          renderCatalog(false);
        }
        return;
      }

      // Wishlist toggle
      const favBtn = target.closest("[data-fav]");
      if (favBtn) {
        e.stopPropagation();
        toggleWishlist(favBtn.dataset.fav);
        return;
      }

      // Quick add
      const addBtn = target.closest("[data-quick-add]");
      if (addBtn) {
        e.stopPropagation();
        addToBag(addBtn.dataset.quickAdd, 1);
        return;
      }

      // Notify me
      const notifyBtn = target.closest("[data-notify]");
      if (notifyBtn) {
        e.stopPropagation();
        closeAllDrawers();
        openNotifyModal(notifyBtn.dataset.notify);
        return;
      }

      // Open product quick-view modal
      const openBtn = target.closest("[data-open]");
      if (openBtn) {
        openProductModal(openBtn.dataset.open);
        return;
      }

      // Bag item controls
      const decBtn = target.closest("[data-bag-dec]");
      if (decBtn) {
        const idx = Number(decBtn.dataset.bagDec);
        if (state.bag[idx]) {
          state.bag[idx].qty--;
          if (state.bag[idx].qty <= 0) state.bag.splice(idx, 1);
          saveJSON("amo_bag_v1", state.bag);
          renderBag();
        }
        return;
      }
      const incBtn = target.closest("[data-bag-inc]");
      if (incBtn) {
        const idx = Number(incBtn.dataset.bagInc);
        const item = state.bag[idx];
        if (item) {
          if (item.qty < item.maxStock) {
            item.qty++;
            saveJSON("amo_bag_v1", state.bag);
            renderBag();
          } else {
            showToast(`Only ${item.maxStock} left in stock`);
          }
        }
        return;
      }
      const delBtn = target.closest("[data-bag-del]");
      if (delBtn) {
        state.bag.splice(Number(delBtn.dataset.bagDel), 1);
        saveJSON("amo_bag_v1", state.bag);
        renderBag();
        return;
      }

      // Help triggers
      const helpBtn = target.closest("[data-help]");
      if (helpBtn) {
        closeAllDrawers();
        openHelpModal(helpBtn.dataset.help);
        return;
      }
      const helpTab = target.closest("[data-help-tab]");
      if (helpTab) {
        openHelpModal(helpTab.dataset.helpTab);
        return;
      }

      if (target.closest(".mobile-anchor-link")) {
        closeAllDrawers();
      }
    });

    // Sort & Search
    $("#sortSelect")?.addEventListener("change", (e) => {
      state.sort = e.target.value;
      renderCatalog(true);
    });

    $("#searchToggleBtn")?.addEventListener("click", () => {
      const bar = $("#searchBar");
      bar.hidden = !bar.hidden;
      if (!bar.hidden) $("#globalSearchInput")?.focus();
    });

    $("#searchCloseBtn")?.addEventListener("click", () => {
      $("#searchBar").hidden = true;
      state.search = "";
      $("#globalSearchInput").value = "";
      renderCatalog(false);
    });

    $("#globalSearchInput")?.addEventListener("input", (e) => {
      state.search = e.target.value;
      renderCatalog(false);
      if (state.search.trim().length > 1) {
        $("#catalog")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });

    $("#resetFiltersBtn")?.addEventListener("click", () => {
      state.category = "all";
      state.stockFilter = "all";
      state.search = "";
      $("#globalSearchInput").value = "";
      renderCatalog(true);
    });

    // Drawers
    $("#bagOpenBtn")?.addEventListener("click", () => openDrawer("#bagDrawer"));
    $("#bagCloseBtn")?.addEventListener("click", () => closeAllDrawers());
    $("#wishlistOpenBtn")?.addEventListener("click", () => openDrawer("#wishlistDrawer"));
    $("#wishlistCloseBtn")?.addEventListener("click", () => closeAllDrawers());
    $("#mobileMenuOpen")?.addEventListener("click", () => {
      $("#mobileMenuOpen").setAttribute("aria-expanded", "true");
      openDrawer("#mobileDrawer");
    });
    $("#mobileMenuClose")?.addEventListener("click", () => closeAllDrawers());
    $("#drawerBackdrop")?.addEventListener("click", () => closeAllDrawers());

    // Modals close
    $("#productModalClose")?.addEventListener("click", closeProductModal);
    $("#productModalBackdrop")?.addEventListener("click", (e) => {
      if (e.target === $("#productModalBackdrop")) closeProductModal();
    });

    $("#notifyModalClose")?.addEventListener("click", () => {
      $("#notifyModalBackdrop").hidden = true;
      document.body.style.overflow = "";
    });
    $("#notifyModalBackdrop")?.addEventListener("click", (e) => {
      if (e.target === $("#notifyModalBackdrop")) {
        $("#notifyModalBackdrop").hidden = true;
        document.body.style.overflow = "";
      }
    });

    $("#helpModalClose")?.addEventListener("click", () => {
      $("#helpModalBackdrop").hidden = true;
      document.body.style.overflow = "";
    });
    $("#helpModalBackdrop")?.addEventListener("click", (e) => {
      if (e.target === $("#helpModalBackdrop")) {
        $("#helpModalBackdrop").hidden = true;
        document.body.style.overflow = "";
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeProductModal();
        closeAllDrawers();
        $("#notifyModalBackdrop").hidden = true;
        $("#helpModalBackdrop").hidden = true;
        document.body.style.overflow = "";
      }
    });

    // Forms
    $("#newsletterForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("#newsName").value.trim();
      const email = $("#newsEmail").value.trim();
      const status = $("#newsletterStatus");
      if (!name || !email || !email.includes("@")) {
        status.textContent = "Please enter your name and a valid email address.";
        status.classList.add("is-error");
        return;
      }
      status.classList.remove("is-error");
      status.textContent = `Welcome, ${name}. You are on the AMO NYC list.`;
      e.target.reset();
    });

    $("#notifyForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const email = $("#notifyEmailInput").value.trim();
      const status = $("#notifyStatus");
      if (!email || !email.includes("@")) {
        status.textContent = "Please enter a valid email address.";
        status.classList.add("is-error");
        return;
      }
      status.classList.remove("is-error");
      status.textContent = "Added to restock alerts. We will email you first.";
      setTimeout(() => {
        $("#notifyModalBackdrop").hidden = true;
        document.body.style.overflow = "";
      }, 1200);
    });

    $("#checkoutBtn")?.addEventListener("click", () => {
      if (!state.bag.length) return;
      const pickup = $("#pickupCheckbox")?.checked;
      const orderNum = Math.floor(10000 + Math.random() * 90000);
      $("#checkoutStatus").textContent = pickup
        ? `Order #AMO-${orderNum} reserved for SoHo pickup at 6 Prince Street.`
        : `Order #AMO-${orderNum} confirmed. Thank you for shopping AMO NYC.`;
      state.bag = [];
      saveJSON("amo_bag_v1", state.bag);
      setTimeout(() => {
        renderBag();
        showToast(`Order #AMO-${orderNum} placed`);
      }, 1800);
    });
  }

  /* ------------------------------------------------------------------------
     Init
     ------------------------------------------------------------------------ */
  updateNyStoreStatus();
  initHero();
  renderCategoryStrip();
  renderCatalog(false);
  renderBag();
  renderWishlist();
  bindEvents();
  initMotion();
})();
