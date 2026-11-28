const TOKEN_KEY = "eduswap_auth_token";
const API_BASE = window.EDUSWAP_API_URL || "http://localhost:3000";

const CATEGORY_THUMB = {
  textbook: "assets/textbook.svg",
  notes: "assets/notes.svg",
  gadget: "assets/gadget.svg",
};

const state = {
  token: localStorage.getItem(TOKEN_KEY) || "",
  user: null,
  listings: [],
  threads: [],
  activeThreadId: null,
  selectedCategory: "all",
  searchQuery: "",
  selectedCollege: "all",
  activeListingId: null,
  authMode: "login",
  pendingAction: null,
};

const el = {
  navLinks: document.querySelectorAll("[data-nav]"),
  views: document.querySelectorAll(".view"),
  mainNav: document.getElementById("main-nav"),
  menuToggle: document.getElementById("menu-toggle"),
  searchForm: document.getElementById("search-form"),
  searchInput: document.getElementById("search-input"),
  collegeSelect: document.getElementById("college-select"),
  categoryPills: document.querySelectorAll(".pill[data-category]"),
  listingsGrid: document.getElementById("listings-grid"),
  resultsCount: document.getElementById("results-count"),
  resetFiltersBtn: document.getElementById("reset-filters-btn"),
  startSwappingBtn: document.getElementById("start-swapping-btn"),

  profileGuest: document.getElementById("profile-guest"),
  profileContent: document.getElementById("profile-content"),
  profileAvatar: document.getElementById("profile-avatar"),
  profileName: document.getElementById("profile-name"),
  profileCollege: document.getElementById("profile-college"),
  profileBio: document.getElementById("profile-bio"),
  statListed: document.getElementById("stat-listed"),
  statCollegeShort: document.getElementById("stat-college-short"),
  myListingsList: document.getElementById("my-listings-list"),
  toggleEditProfileBtn: document.getElementById("toggle-edit-profile-btn"),
  editProfileForm: document.getElementById("edit-profile-form"),
  editName: document.getElementById("edit-name"),
  editCollege: document.getElementById("edit-college"),
  editDepartment: document.getElementById("edit-department"),
  editBio: document.getElementById("edit-bio"),
  logoutBtn: document.getElementById("logout-btn"),

  messagesGuest: document.getElementById("messages-guest"),
  messagesContent: document.getElementById("messages-content"),
  threadsList: document.getElementById("threads-list"),
  chatPeerName: document.getElementById("chat-peer-name"),
  chatItemContext: document.getElementById("chat-item-context"),
  chatMessages: document.getElementById("chat-messages"),
  chatForm: document.getElementById("chat-form"),
  chatInput: document.getElementById("chat-input"),
  unreadBadge: document.getElementById("unread-badge"),

  sellGuest: document.getElementById("sell-guest"),
  sellForm: document.getElementById("sell-form"),

  swapModal: document.getElementById("swap-modal"),
  modalClose: document.getElementById("modal-close"),
  modalImg: document.getElementById("modal-img"),
  modalTitle: document.getElementById("modal-title"),
  modalSubtitle: document.getElementById("modal-subtitle"),
  modalCollege: document.getElementById("modal-college"),
  modalSwapFor: document.getElementById("modal-swap-for"),
  modalOwner: document.getElementById("modal-owner"),
  swapRequestForm: document.getElementById("swap-request-form"),
  swapOfferInput: document.getElementById("swap-offer-input"),

  authModal: document.getElementById("auth-modal"),
  authModalClose: document.getElementById("auth-modal-close"),
  authTabs: document.querySelectorAll(".auth-tab[data-auth-mode]"),
  authModalTitle: document.getElementById("auth-modal-title"),
  authForm: document.getElementById("auth-form"),
  registerFields: document.getElementById("register-fields"),
  authName: document.getElementById("auth-name"),
  authCollege: document.getElementById("auth-college"),
  authDepartment: document.getElementById("auth-department"),
  authEmail: document.getElementById("auth-email"),
  authPassword: document.getElementById("auth-password"),
  authError: document.getElementById("auth-error"),
  authSubmitBtn: document.getElementById("auth-submit-btn"),

  toast: document.getElementById("toast"),
};

let toastTimer = null;

function showToast(message) {
  el.toast.textContent = message;
  el.toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.classList.add("hidden");
  }, 3200);
}

async function apiFetch(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

function getThumbForListing(item) {
  if (item.title && item.title.toLowerCase().includes("physics")) {
    return "assets/physics-guide.svg";
  }
  return CATEGORY_THUMB[item.category] || "assets/textbook.svg";
}

function getInitials(name) {
  return String(name || "US")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

function setToken(token) {
  state.token = token || "";
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function loadCurrentUser() {
  if (!state.token) {
    state.user = null;
    return;
  }
  try {
    const data = await apiFetch("/api/auth/me");
    state.user = data.user;
  } catch {
    setToken("");
    state.user = null;
  }
}

async function fetchListings() {
  try {
    const params = new URLSearchParams();
    if (state.searchQuery.trim()) params.set("q", state.searchQuery.trim());
    if (state.selectedCollege !== "all") params.set("college", state.selectedCollege);
    if (state.selectedCategory !== "all") params.set("category", state.selectedCategory);
    const qs = params.toString();
    const data = await apiFetch(`/api/listings${qs ? `?${qs}` : ""}`);
    state.listings = data.listings || [];
    renderListings();
  } catch (err) {
    el.resultsCount.textContent = "Backend offline";
    el.listingsGrid.innerHTML = "";
    const box = document.createElement("div");
    box.className = "empty-state";
    box.textContent = `Could not reach backend API (${API_BASE}). Start the backend server or check config.js. (${err.message})`;
    el.listingsGrid.appendChild(box);
  }
}

async function fetchThreads() {
  if (!state.user) {
    state.threads = [];
    el.unreadBadge.classList.add("hidden");
    return;
  }
  try {
    const data = await apiFetch("/api/threads");
    state.threads = data.threads || [];
    if (!state.activeThreadId && state.threads.length > 0) {
      state.activeThreadId = state.threads[0].id;
    }
    el.unreadBadge.textContent = String(state.threads.length);
    el.unreadBadge.classList.toggle("hidden", state.threads.length === 0);
  } catch {
    state.threads = [];
  }
}

function createListingCard(item) {
  const card = document.createElement("article");
  card.className = "card listing-card";
  card.tabIndex = 0;
  card.setAttribute("role", "button");
  card.setAttribute("aria-label", `View ${item.title}`);

  const img = document.createElement("img");
  img.className = "listing-thumb";
  img.src = getThumbForListing(item);
  img.alt = item.category === "gadget" ? "Gadget" : "Textbook";

  const title = document.createElement("h3");
  title.className = "listing-title";
  title.textContent = item.title;

  const subtitle = document.createElement("p");
  subtitle.className = "listing-subtitle";
  subtitle.textContent = item.details;

  const collegeP = document.createElement("p");
  collegeP.className = "listing-detail";
  const collegeLabel = document.createElement("strong");
  collegeLabel.textContent = "College: ";
  collegeP.append(collegeLabel, document.createTextNode(item.college));

  const swapP = document.createElement("p");
  swapP.className = "listing-detail";
  const swapLabel = document.createElement("strong");
  swapLabel.textContent = "Swap for: ";
  swapP.append(swapLabel, document.createTextNode(item.swap_for));

  const actions = document.createElement("div");
  actions.className = "listing-actions";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn-card-swap";
  btn.textContent =
    state.user && Number(item.user_id) === Number(state.user.id)
      ? "Your Listing"
      : "Request Swap";
  actions.appendChild(btn);

  card.append(img, title, subtitle, collegeP, swapP, actions);

  const openModal = () => openSwapModal(item.id);
  card.addEventListener("click", openModal);
  card.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openModal();
    }
  });

  return card;
}

function renderListings() {
  el.listingsGrid.innerHTML = "";
  const isFiltered =
    state.selectedCategory !== "all" ||
    state.selectedCollege !== "all" ||
    state.searchQuery.trim() !== "";

  el.resetFiltersBtn.classList.toggle("hidden", !isFiltered);
  el.resultsCount.textContent = `Showing ${state.listings.length} ${
    state.listings.length === 1 ? "item" : "items"
  }`;

  if (state.listings.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent =
      "No matching books or study materials found. Try clearing your filters or list an item under Sell/Swap.";
    el.listingsGrid.appendChild(empty);
    return;
  }

  state.listings.forEach((item) => {
    el.listingsGrid.appendChild(createListingCard(item));
  });
}

function renderProfile() {
  const isLoggedIn = Boolean(state.user);
  el.profileGuest.classList.toggle("hidden", isLoggedIn);
  el.profileContent.classList.toggle("hidden", !isLoggedIn);
  if (!isLoggedIn) return;

  const user = state.user;
  el.profileAvatar.textContent = getInitials(user.name);
  el.profileName.textContent = user.name;
  el.profileCollege.textContent = user.department
    ? `${user.college} • ${user.department}`
    : user.college;
  el.profileBio.textContent =
    user.bio || "Swapping textbooks, study notes, and gadgets on campus.";
  el.statCollegeShort.textContent = user.college;

  el.editName.value = user.name;
  el.editCollege.value = user.college;
  el.editDepartment.value = user.department || "";
  el.editBio.value = user.bio || "";

  const mine = state.listings.filter((item) => Number(item.user_id) === Number(user.id));
  el.statListed.textContent = String(mine.length);
  el.myListingsList.innerHTML = "";

  if (mine.length === 0) {
    const p = document.createElement("p");
    p.className = "listing-subtitle";
    p.textContent = "You haven't posted any items yet. Click '+ Post New Item' to get started.";
    el.myListingsList.appendChild(p);
    return;
  }

  mine.forEach((item) => {
    const row = document.createElement("div");
    row.className = "my-listing-row";

    const info = document.createElement("div");
    const h4 = document.createElement("h4");
    h4.textContent = item.title;
    const p = document.createElement("p");
    p.textContent = `${item.college} • Swap for: ${item.swap_for}`;
    info.append(h4, p);

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "btn-outline btn-danger-outline";
    removeBtn.textContent = "Remove";
    removeBtn.addEventListener("click", async () => {
      try {
        await apiFetch(`/api/listings/${item.id}`, { method: "DELETE" });
        await fetchListings();
        renderProfile();
        showToast(`Removed "${item.title}"`);
      } catch (err) {
        showToast(err.message);
      }
    });

    row.append(info, removeBtn);
    el.myListingsList.appendChild(row);
  });
}

function renderSellView() {
  const isLoggedIn = Boolean(state.user);
  el.sellGuest.classList.toggle("hidden", isLoggedIn);
  el.sellForm.classList.toggle("hidden", !isLoggedIn);
  if (isLoggedIn) {
    const collegeField = document.getElementById("item-college");
    if (collegeField && state.user.college) {
      collegeField.value = state.user.college;
    }
  }
}

function formatMessageTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function renderMessages() {
  const isLoggedIn = Boolean(state.user);
  el.messagesGuest.classList.toggle("hidden", isLoggedIn);
  el.messagesContent.classList.toggle("hidden", !isLoggedIn);
  if (!isLoggedIn) return;

  el.threadsList.innerHTML = "";

  if (state.threads.length === 0) {
    const empty = document.createElement("p");
    empty.className = "listing-subtitle";
    empty.style.padding = "18px";
    empty.textContent = "No conversations yet. Click any listing and request a swap to start chatting.";
    el.threadsList.appendChild(empty);
    el.chatPeerName.textContent = "No active chat";
    el.chatItemContext.textContent = "";
    el.chatMessages.innerHTML = "";
    return;
  }

  state.threads.forEach((thread) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `thread-item${Number(thread.id) === Number(state.activeThreadId) ? " active" : ""}`;

    const top = document.createElement("div");
    top.className = "thread-top";
    const name = document.createElement("strong");
    name.textContent = thread.peerName;
    const college = document.createElement("span");
    college.className = "thread-college";
    college.textContent = thread.peerCollege;
    top.append(name, college);

    const preview = document.createElement("div");
    preview.className = "thread-preview";
    const lastMsg = thread.messages[thread.messages.length - 1];
    preview.textContent = lastMsg ? lastMsg.body : thread.itemTitle;

    btn.append(top, preview);
    btn.addEventListener("click", () => {
      state.activeThreadId = thread.id;
      renderMessages();
    });

    el.threadsList.appendChild(btn);
  });

  const activeThread =
    state.threads.find((t) => Number(t.id) === Number(state.activeThreadId)) || state.threads[0];
  state.activeThreadId = activeThread.id;

  el.chatPeerName.textContent = activeThread.peerName;
  el.chatItemContext.textContent = `${activeThread.peerCollege} • ${activeThread.itemTitle}`;
  el.chatMessages.innerHTML = "";

  activeThread.messages.forEach((msg) => {
    const isMe = Number(msg.senderId) === Number(state.user.id);
    const bubble = document.createElement("div");
    bubble.className = `msg-bubble ${isMe ? "sent" : "received"}`;
    bubble.appendChild(document.createTextNode(msg.body));

    const time = document.createElement("span");
    time.className = "msg-time";
    time.textContent = formatMessageTime(msg.createdAt);
    bubble.appendChild(time);

    el.chatMessages.appendChild(bubble);
  });

  el.chatMessages.scrollTop = el.chatMessages.scrollHeight;
}

function openAuthModal(mode = "login", pendingAction = null) {
  state.authMode = mode;
  state.pendingAction = pendingAction;
  const isRegister = mode === "register";

  el.authTabs.forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.authMode === mode);
  });
  el.registerFields.classList.toggle("hidden", !isRegister);
  el.authName.required = isRegister;
  el.authModalTitle.textContent = isRegister ? "Create Your EduSwap Profile" : "Log In to EduSwap";
  el.authSubmitBtn.textContent = isRegister ? "Create Profile" : "Log In";
  el.authError.classList.add("hidden");
  el.authModal.classList.remove("hidden");
}

function closeAuthModal() {
  el.authModal.classList.add("hidden");
  state.pendingAction = null;
}

function openSwapModal(listingId) {
  const item = state.listings.find((entry) => Number(entry.id) === Number(listingId));
  if (!item) return;

  state.activeListingId = item.id;
  el.modalImg.src = getThumbForListing(item);
  el.modalTitle.textContent = item.title;
  el.modalSubtitle.textContent = item.details;
  el.modalCollege.textContent = item.college;
  el.modalSwapFor.textContent = item.swap_for;
  el.modalOwner.textContent = item.owner_name;

  const isOwnListing = state.user && Number(item.user_id) === Number(state.user.id);
  el.swapRequestForm.classList.toggle("hidden", Boolean(isOwnListing));
  el.swapOfferInput.value = `Hi ${item.owner_name.split(" ")[0]}, I'm interested in "${item.title}". Is it still available for swap?`;
  el.swapModal.classList.remove("hidden");
}

function closeSwapModal() {
  el.swapModal.classList.add("hidden");
  state.activeListingId = null;
}

async function navigateTo(route) {
  const validRoutes = ["home", "listings", "profile", "messages", "sell-swap"];
  const target = validRoutes.includes(route) ? route : "home";
  const viewId = target === "listings" ? "home" : target;

  el.views.forEach((view) => {
    view.classList.toggle("active", view.id === `view-${viewId}`);
  });

  el.navLinks.forEach((link) => {
    link.classList.toggle("active", link.dataset.nav === target);
  });

  el.mainNav.classList.remove("open");
  el.menuToggle.setAttribute("aria-expanded", "false");

  if (target === "listings") {
    document.getElementById("listings").scrollIntoView({ behavior: "smooth" });
  } else {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (target === "profile") renderProfile();
  if (target === "sell-swap") renderSellView();
  if (target === "messages") {
    await fetchThreads();
    renderMessages();
  }
}

function initEvents() {
  el.menuToggle.addEventListener("click", () => {
    const isOpen = el.mainNav.classList.toggle("open");
    el.menuToggle.setAttribute("aria-expanded", String(isOpen));
  });

  el.navLinks.forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      const target = link.dataset.nav;
      window.location.hash = `#${target}`;
      navigateTo(target);
    });
  });

  document.querySelectorAll("[data-goto]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.goto;
      window.location.hash = `#${target}`;
      navigateTo(target);
    });
  });

  window.addEventListener("hashchange", () => {
    const route = window.location.hash.replace("#", "") || "home";
    navigateTo(route);
  });

  el.startSwappingBtn.addEventListener("click", () => {
    window.location.hash = "#listings";
    navigateTo("listings");
  });

  el.searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    state.searchQuery = el.searchInput.value;
    state.selectedCollege = el.collegeSelect.value;
    window.location.hash = "#listings";
    navigateTo("listings");
    fetchListings();
  });

  el.collegeSelect.addEventListener("change", () => {
    state.selectedCollege = el.collegeSelect.value;
    fetchListings();
  });

  let searchDebounce = null;
  el.searchInput.addEventListener("input", () => {
    state.searchQuery = el.searchInput.value;
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(fetchListings, 200);
  });

  el.categoryPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      el.categoryPills.forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      state.selectedCategory = pill.dataset.category;
      fetchListings();
    });
  });

  el.resetFiltersBtn.addEventListener("click", () => {
    state.selectedCategory = "all";
    state.selectedCollege = "all";
    state.searchQuery = "";
    el.searchInput.value = "";
    el.collegeSelect.value = "all";
    el.categoryPills.forEach((p) => p.classList.toggle("active", p.dataset.category === "all"));
    fetchListings();
  });

  // Guest CTA buttons
  document.getElementById("profile-open-register").addEventListener("click", () => openAuthModal("register"));
  document.getElementById("profile-open-login").addEventListener("click", () => openAuthModal("login"));
  document.getElementById("messages-open-login").addEventListener("click", () => openAuthModal("login"));
  document.getElementById("messages-open-register").addEventListener("click", () => openAuthModal("register"));
  document.getElementById("sell-open-register").addEventListener("click", () => openAuthModal("register"));
  document.getElementById("sell-open-login").addEventListener("click", () => openAuthModal("login"));

  // Auth modal tabs & form
  el.authTabs.forEach((tab) => {
    tab.addEventListener("click", () => openAuthModal(tab.dataset.authMode, state.pendingAction));
  });
  el.authModalClose.addEventListener("click", closeAuthModal);
  el.authModal.addEventListener("click", (event) => {
    if (event.target === el.authModal) closeAuthModal();
  });

  el.authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    el.authError.classList.add("hidden");
    const isRegister = state.authMode === "register";
    const endpoint = isRegister ? "/api/auth/register" : "/api/auth/login";

    const payload = isRegister
      ? {
          name: el.authName.value.trim(),
          college: el.authCollege.value,
          department: el.authDepartment.value.trim(),
          email: el.authEmail.value.trim(),
          password: el.authPassword.value,
        }
      : {
          email: el.authEmail.value.trim(),
          password: el.authPassword.value,
        };

    try {
      const data = await apiFetch(endpoint, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setToken(data.token);
      state.user = data.user;
      const pending = state.pendingAction;
      closeAuthModal();
      el.authForm.reset();
      await fetchThreads();
      renderListings();
      renderProfile();
      renderSellView();
      renderMessages();
      showToast(`Welcome, ${data.user.name}!`);
      if (typeof pending === "function") pending();
    } catch (err) {
      el.authError.textContent = err.message;
      el.authError.classList.remove("hidden");
    }
  });

  // Profile edit & logout
  el.toggleEditProfileBtn.addEventListener("click", () => {
    el.editProfileForm.classList.toggle("hidden");
  });

  el.editProfileForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const data = await apiFetch("/api/profile", {
        method: "PUT",
        body: JSON.stringify({
          name: el.editName.value.trim(),
          college: el.editCollege.value,
          department: el.editDepartment.value.trim(),
          bio: el.editBio.value.trim(),
        }),
      });
      state.user = data.user;
      el.editProfileForm.classList.add("hidden");
      renderProfile();
      fetchListings();
      showToast("Profile updated!");
    } catch (err) {
      showToast(err.message);
    }
  });

  el.logoutBtn.addEventListener("click", () => {
    setToken("");
    state.user = null;
    state.threads = [];
    el.unreadBadge.classList.add("hidden");
    renderListings();
    renderProfile();
    renderSellView();
    renderMessages();
    showToast("Logged out");
  });

  // Swap modal
  el.modalClose.addEventListener("click", closeSwapModal);
  el.swapModal.addEventListener("click", (event) => {
    if (event.target === el.swapModal) closeSwapModal();
  });

  el.swapRequestForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const listingId = state.activeListingId;
    const message = el.swapOfferInput.value.trim();
    if (!listingId || !message) return;

    const sendRequest = async () => {
      try {
        const data = await apiFetch("/api/threads", {
          method: "POST",
          body: JSON.stringify({ listingId, message }),
        });
        await fetchThreads();
        if (data.thread) state.activeThreadId = data.thread.id;
        closeSwapModal();
        showToast("Swap request sent!");
        window.location.hash = "#messages";
        navigateTo("messages");
      } catch (err) {
        showToast(err.message);
      }
    };

    if (!state.user) {
      openAuthModal("register", sendRequest);
      return;
    }
    await sendRequest();
  });

  // Chat reply
  el.chatForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const body = el.chatInput.value.trim();
    if (!body || !state.activeThreadId) return;

    try {
      await apiFetch(`/api/threads/${state.activeThreadId}/messages`, {
        method: "POST",
        body: JSON.stringify({ body }),
      });
      el.chatInput.value = "";
      await fetchThreads();
      renderMessages();
    } catch (err) {
      showToast(err.message);
    }
  });

  // Sell / Swap publish
  el.sellForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const title = document.getElementById("item-title").value.trim();
    const category = document.getElementById("item-category").value;
    const college = document.getElementById("item-college").value;
    const details = document.getElementById("item-details").value.trim();
    const swapFor = document.getElementById("item-swap-for").value.trim();
    if (!title || !details || !swapFor) return;

    try {
      await apiFetch("/api/listings", {
        method: "POST",
        body: JSON.stringify({ title, category, college, details, swapFor }),
      });
      el.sellForm.reset();
      await fetchListings();
      renderProfile();
      showToast(`Published "${title}"!`);
      window.location.hash = "#listings";
      navigateTo("listings");
    } catch (err) {
      showToast(err.message);
    }
  });
}

async function bootstrap() {
  initEvents();
  await loadCurrentUser();
  await Promise.all([fetchListings(), fetchThreads()]);
  renderProfile();
  renderSellView();
  const initialRoute = window.location.hash.replace("#", "") || "home";
  navigateTo(initialRoute);
}

bootstrap();
