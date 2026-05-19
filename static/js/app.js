// Shared DOM references for search, results, and detail states.
const searchForm = document.getElementById("searchForm");
const searchInput = document.getElementById("searchInput");
const searchBox = document.getElementById("searchBox");
const searchError = document.getElementById("searchError");

const loading = document.getElementById("loading");
const resultsSection = document.getElementById("resultsSection");
const moviesGrid = document.getElementById("moviesGrid");
const noResults = document.getElementById("noResults");

const detailView = document.getElementById("detailView");
const backBtn = document.getElementById("backBtn");
const backdropImg = document.getElementById("backdropImg");
const backdropFallback = document.getElementById("backdropFallback");
const detailPoster = document.getElementById("detailPoster");
const detailPosterFallback = document.getElementById("detailPosterFallback");
const detailTitle = document.getElementById("detailTitle");
const detailTagline = document.getElementById("detailTagline");
const detailRating = document.getElementById("detailRating");
const detailRuntime = document.getElementById("detailRuntime");
const detailGenresList = document.getElementById("detailGenresList");
const detailOverview = document.getElementById("detailOverview");
const castList = document.getElementById("castList");
const trailerFrame = document.getElementById("trailerFrame");
const noTrailer = document.getElementById("noTrailer");

const POSTER_BASE = "https://image.tmdb.org/t/p/w500";
const BACKDROP_BASE = "https://image.tmdb.org/t/p/w1280";

// Switch between the results grid and the movie detail screen.
function showView(view) {
  loading.classList.remove("active");
  resultsSection.classList.toggle("active", view === "results");
  detailView.classList.toggle("active", view === "detail");
}

// Show the loading state while search/detail requests are in flight.
function showLoading() {
  loading.classList.add("active");
  resultsSection.classList.remove("active");
  detailView.classList.remove("active");
}

// Convert TMDB runtime minutes into a friendlier label.
function formatRuntime(minutes) {
  if (!minutes) {
    return "Runtime unavailable";
  }

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  if (!hours) {
    return `${remainingMinutes}m`;
  }

  return `${hours}h ${remainingMinutes}m`;
}

function extractYear(dateStr) {
  return dateStr ? dateStr.slice(0, 4) : "N/A";
}

// Highlight the search box when the user submits an empty query.
function showSearchError() {
  searchBox.classList.add("error");
  searchError.classList.add("visible");
  searchInput.focus();
}

// Remove the empty-query styling once the input is valid again.
function clearSearchError() {
  searchBox.classList.remove("error");
  searchError.classList.remove("visible");
}

// Escape dynamic text before placing it inside template literals.
function escapeHtml(value) {
  const node = document.createElement("div");
  node.appendChild(document.createTextNode(value));
  return node.innerHTML;
}

// Keep the tagline wrapped in quotes to match the reference layout.
function formatTagline(tagline) {
  if (!tagline) {
    return "";
  }

  const trimmed = tagline.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed;
  }

  return `"${trimmed}"`;
}

// Fetch search results from the Flask API and swap the UI into results mode.
async function doSearch() {
  const query = searchInput.value.trim();

  if (!query) {
    showSearchError();
    return;
  }

  clearSearchError();
  showLoading();

  try {
    const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || `Search failed with status ${response.status}`);
    }

    renderResults(data.results || []);
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (error) {
    console.error("Search failed:", error);
    renderResults([]);
  }
}

// Render either the results grid or the empty-state message.
function renderResults(movies) {
  moviesGrid.innerHTML = "";
  noResults.classList.remove("active");

  showView("results");

  if (!movies.length) {
    noResults.classList.add("active");
    return;
  }

  movies.forEach((movie) => {
    moviesGrid.appendChild(buildMovieCard(movie));
  });
}

// Build one keyboard-accessible movie card for the results grid.
function buildMovieCard(movie) {
  const card = document.createElement("article");
  const title = movie.title || "Untitled";
  const year = extractYear(movie.release_date);
  const rating = movie.vote_average ? movie.vote_average.toFixed(1) : "N/A";
  const posterUrl = movie.poster_path ? `${POSTER_BASE}${movie.poster_path}` : "";

  card.className = "movie-card";
  card.tabIndex = 0;
  card.setAttribute("role", "listitem");

  card.innerHTML = `
    <div class="movie-card__poster-frame">
      ${posterUrl
        ? `<img class="movie-card__poster" src="${posterUrl}" alt="${escapeHtml(title)} poster" loading="lazy">`
        : `<div class="movie-card__placeholder">No Poster Available</div>`}
    </div>
    <div class="movie-card__content">
      <h3 class="movie-card__title">${escapeHtml(title)}</h3>
      <div class="movie-card__meta">
        <span class="movie-card__year">${year}</span>
        <span class="movie-card__rating">&#9733; ${rating}</span>
      </div>
    </div>
  `;

  card.addEventListener("click", () => loadMovieDetail(movie.id));
  card.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      loadMovieDetail(movie.id);
    }
  });

  return card;
}

// Load the full movie payload before switching to the detail screen.
async function loadMovieDetail(movieId) {
  showLoading();
  // Clear the previous embed immediately so audio cannot keep playing between views.
  trailerFrame.src = "";

  try {
    const response = await fetch(`/api/movie/${movieId}`);
    const movie = await response.json();

    if (!response.ok) {
      throw new Error(movie.error || `Detail failed with status ${response.status}`);
    }

    renderDetail(movie);
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (error) {
    console.error("Movie detail failed:", error);
    showView("results");
  }
}

// Populate the detail view with metadata, cast, artwork, and trailer state.
function renderDetail(movie) {
  const title = movie.title || "Untitled";
  const rating = movie.vote_average ? movie.vote_average.toFixed(1) : "N/A";
  const genres = (movie.genres || []).map((genre) => genre.name);
  const cast = movie.credits && movie.credits.cast ? movie.credits.cast.slice(0, 5) : [];

  detailTitle.textContent = title;
  detailTagline.textContent = formatTagline(movie.tagline);
  detailTagline.style.display = movie.tagline ? "block" : "none";
  detailRating.textContent = `\u2605 ${rating}/10`;
  detailRuntime.textContent = formatRuntime(movie.runtime);
  detailOverview.textContent = movie.overview || "No overview available.";

  if (movie.backdrop_path) {
    backdropImg.src = `${BACKDROP_BASE}${movie.backdrop_path}`;
    backdropImg.alt = `${title} backdrop`;
    backdropImg.style.display = "block";
    backdropFallback.style.display = "none";
  } else {
    backdropImg.src = "";
    backdropImg.style.display = "none";
    backdropFallback.style.display = "flex";
  }

  if (movie.poster_path) {
    detailPoster.src = `${POSTER_BASE}${movie.poster_path}`;
    detailPoster.alt = `${title} poster`;
    detailPoster.style.display = "block";
    detailPosterFallback.style.display = "none";
  } else {
    detailPoster.src = "";
    detailPoster.style.display = "none";
    detailPosterFallback.style.display = "flex";
  }

  detailGenresList.innerHTML = "";
  if (genres.length) {
    genres.forEach((genre) => {
      const pill = document.createElement("span");
      pill.className = "genre-pill";
      pill.textContent = genre;
      detailGenresList.appendChild(pill);
    });
  }

  castList.innerHTML = "";
  if (cast.length) {
    cast.forEach((member) => {
      const pill = document.createElement("span");
      pill.className = "cast-pill";
      pill.textContent = member.name;
      castList.appendChild(pill);
    });
  } else {
    const emptyCast = document.createElement("span");
    emptyCast.className = "cast-pill";
    emptyCast.textContent = "No cast information available.";
    castList.appendChild(emptyCast);
  }

  if (movie.youtube_trailer_id) {
    trailerFrame.src = `https://www.youtube.com/embed/${movie.youtube_trailer_id}?rel=0`;
    trailerFrame.style.display = "block";
    noTrailer.classList.remove("active");
  } else {
    trailerFrame.src = "";
    trailerFrame.style.display = "none";
    noTrailer.classList.add("active");
  }

  showView("detail");
}

// Search submission drives the main app flow.
searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  doSearch();
});

// Live input clears the validation message once the field is no longer empty.
searchInput.addEventListener("input", () => {
  if (searchInput.value.trim()) {
    clearSearchError();
  }
});

// The back button returns to the grid and stops any active trailer playback.
backBtn.addEventListener("click", () => {
  // Reset the iframe on exit so YouTube playback stops when returning to results.
  trailerFrame.src = "";
  showView("results");
  window.scrollTo({ top: 0, behavior: "smooth" });
});
