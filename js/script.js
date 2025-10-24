/* -------------------------------------------------
   PDF Preview & Flipbook – fixed for subsequent PDF loading
   ------------------------------------------------- */
console.log('script loaded');

import * as pdfjsLib from '../lib/pdf.mjs';
pdfjsLib.GlobalWorkerOptions.workerSrc = '../lib/pdf.worker.mjs';

const pdfUpload = document.getElementById('pdfUpload');
const uploadBtn = document.getElementById('uploadBtn');
const previewContainer = document.getElementById('previewContainer');
const pdfViewer = document.getElementById('pdfViewer');
const prevPageBtn = document.getElementById('prevPage');
const nextPageBtn = document.getElementById('nextPage');
const closeViewerBtn = document.getElementById('closeViewer');
const loading = document.getElementById('loading');

let currentPDF = null;          // PDF.js document object
let selectedFiles = [];         // Files chosen by the user
let currentPage = 1;            // Current page number
let totalPages = 0;             // Total pages in current PDF
let turnInstance = null;        // Turn.js instance
let flipbook = document.getElementById('flipbook'); // Will be recreated as needed

/* -------------------------------------------------
   File selection
   ------------------------------------------------- */
pdfUpload.addEventListener('change', e => {
  selectedFiles = Array.from(e.target.files);
});

/* -------------------------------------------------
   Upload button – generate preview thumbnails
   ------------------------------------------------- */
uploadBtn.addEventListener('click', async () => {
  console.log('uploadBtn clicked');
  if (selectedFiles.length === 0) {
    alert('未選擇任何檔案');
    return;
  }

  previewContainer.innerHTML = '';
  loading.classList.remove('hidden');

  for (const file of selectedFiles) {
    if (!file.type.match('application/pdf')) {
      alert(`${file.name} 不是 PDF 文件！`);
      continue;
    }
    if (file.size > 10 * 1024 * 1024) {
      alert(`${file.name} 檔案過大，建議小於 10 MB`);
      continue;
    }

    const url = URL.createObjectURL(file);
    try {
      const pdf = await pdfjsLib.getDocument(url).promise;
      if (pdf.numPages === 0) {
        alert(`${file.name} 沒有可顯示的頁面`);
        continue;
      }
      const page = await pdf.getPage(1);
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const viewport = page.getViewport({ scale: 0.3 });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvasContext: ctx, viewport }).promise;

      const previewDiv = document.createElement('div');
      previewDiv.className = 'preview-item';
      previewDiv.tabIndex = 0; // focusable
      previewDiv.appendChild(canvas);
      const title = document.createElement('p');
      title.textContent = file.name;
      previewDiv.appendChild(title);

      // Click / Enter opens the PDF in the flipbook
      previewDiv.addEventListener('click', () => loadFullPDF(file));
      previewDiv.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') loadFullPDF(file);
      });

      previewContainer.appendChild(previewDiv);
    } catch (err) {
      console.error(`無法載入 ${file.name}:`, err);
      alert(`無法載入 ${file.name}`);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  loading.classList.add('hidden');
});

/* -------------------------------------------------
   Load a PDF into the flipbook view
   ------------------------------------------------- */
async function loadFullPDF(file) {
  loading.classList.remove('hidden');
  pdfViewer.classList.remove('hidden');

  // Recreate flipbook container to ensure clean state
  const oldFlipbook = document.getElementById('flipbook');
  const newFlipbook = document.createElement('div');
  newFlipbook.id = 'flipbook';
  newFlipbook.className = 'flipbook-container';
  oldFlipbook.parentNode.replaceChild(newFlipbook, oldFlipbook);
  flipbook = newFlipbook; // Update reference

  // Clean up previous Turn.js instance
  if (turnInstance) {
    $(flipbook).removeData('turn');
    $(flipbook).off('turning turned start');
    turnInstance = null;
  }

  const url = URL.createObjectURL(file);

  // PDF.js CMap configuration (using CDN)
  const cMapUrl = 'https://unpkg.com/pdfjs-dist@latest/cmaps/';
  const cMapPacked = true;

  try {
    currentPDF = await pdfjsLib.getDocument({
      url,
      cMapUrl,
      cMapPacked
    }).promise;
    if (currentPDF.numPages === 0) {
      alert(`${file.name} 沒有可顯示的頁面`);
      throw new Error('Empty PDF');
    }
    totalPages = currentPDF.numPages;
    currentPage = 1;

    // Always single-page for mobile, double-page for desktop
    const isDesktop = window.innerWidth >= 600;
    const displayMode = isDesktop ? 'double' : 'single';
    const flipbookWidth = isDesktop ? 900 : 450;

    // Render all pages as canvases for Turn.js
    const pageDivs = [];
    for (let i = 1; i <= totalPages; i++) {
      const pageDiv = document.createElement('div');
      pageDiv.className = 'page';
      pageDiv.dataset.page = i;
      pageDiv.style.width = displayMode === 'single' ? '100%' : '50%';
      pageDiv.style.height = '100%';
      pageDiv.style.position = 'relative';
      pageDiv.style.overflow = 'hidden';
      pageDivs.push(pageDiv);
      flipbook.appendChild(pageDiv);
    }

    // Render canvases into each page
    for (let i = 1; i <= totalPages; i++) {
      const pageDiv = pageDivs[i - 1];
      await renderPage(i, pageDiv);
    }

    // Initialize Turn.js with explicit page start
    turnInstance = $(flipbook).turn({
      width: flipbookWidth,
      height: 600,
      autoCenter: true,
      display: displayMode,
      acceleration: true,
      gradients: true,
      pages: totalPages, // Explicitly set page count
      when: {
        turned: function(event, page) {
          currentPage = page;
        }
      }
    });

    // Force start on page 1
    $(flipbook).turn('page', 1);

    // Controls
    prevPageBtn.onclick = () => {
      if (currentPage > 1) $(flipbook).turn('previous');
    };
    nextPageBtn.onclick = () => {
      if (currentPage < totalPages) $(flipbook).turn('next');
    };
    closeViewerBtn.onclick = () => {
      pdfViewer.classList.add('hidden');
      // Recreate flipbook container for clean state
      const oldFlipbook = document.getElementById('flipbook');
      const newFlipbook = document.createElement('div');
      newFlipbook.id = 'flipbook';
      newFlipbook.className = 'flipbook-container';
      oldFlipbook.parentNode.replaceChild(newFlipbook, oldFlipbook);
      flipbook = newFlipbook;
      $(flipbook).removeData('turn');
      $(flipbook).off('turning turned start');
      turnInstance = null;
      currentPDF = null;
    };

    // Swipe for mobile
    if (!isDesktop) {
      flipbook.addEventListener('touchstart', handleTouchStart, { passive: true });
      flipbook.addEventListener('touchend', handleTouchEnd, { passive: true });
    }
  } catch (err) {
    console.error('載入 PDF 失敗:', err);
    alert('無法載入 PDF');
    pdfViewer.classList.add('hidden');
  } finally {
    URL.revokeObjectURL(url);
    loading.classList.add('hidden');
  }
};

/* -------------------------------------------------
   Render a single PDF page into a DIV
   ------------------------------------------------- */
async function renderPage(pageNum, container) {
  if (!currentPDF) return;
  try {
    const page = await currentPDF.getPage(pageNum);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const scale = 1.5;
    const viewport = page.getViewport({ scale });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvasContext: ctx, viewport }).promise;
    container.innerHTML = '';
    container.appendChild(canvas);
  } catch (err) {
    console.error(`渲染頁面 ${pageNum} 失敗:`, err);
  }
}

/* -------------------------------------------------
   Touch swipe for mobile
   ------------------------------------------------- */
let touchStartX = 0;
function handleTouchStart(e) {
  touchStartX = e.touches[0].clientX;
}
function handleTouchEnd(e) {
  const dx = e.changedTouches[0].clientX - touchStartX;
  if (dx > 50 && currentPage > 1) $(flipbook).turn('previous');
  else if (dx < -50 && currentPage < totalPages) $(flipbook).turn('next');
}