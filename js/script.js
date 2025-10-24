console.log('script loaded');
import * as pdfjsLib from '../lib/pdf.mjs';
pdfjsLib.GlobalWorkerOptions.workerSrc = './lib/pdf.worker.mjs';

const pdfUpload = document.getElementById('pdfUpload');
const uploadBtn = document.getElementById('uploadBtn');
const previewContainer = document.getElementById('previewContainer');
const pdfViewer = document.getElementById('pdfViewer');
const pdfSlides = document.getElementById('pdfSlides');
const prevPageBtn = document.getElementById('prevPage');
const nextPageBtn = document.getElementById('nextPage');
const closeViewerBtn = document.getElementById('closeViewer');
const loading = document.getElementById('loading');
let currentPDF = null;
let swiperInstance = null;
let selectedFiles = [];

// 檔案選擇，只記錄 selectedFiles
pdfUpload.addEventListener('change', (event) => {
  selectedFiles = Array.from(event.target.files);
});

// 按鈕觸發預覽
uploadBtn.addEventListener('click', async () => {
  console.log('uploadBtn clicked');
  if (selectedFiles.length === 0) {
    alert('未選擇任何檔案');
    return;
  }

  previewContainer.innerHTML = '';
  loading.classList.remove('hidden');

  for (let file of selectedFiles) {
    if (!file.type.match('application/pdf')) {
      alert(`${file.name} 不是 PDF 文件！`);
      continue;
    }
    if (file.size > 10 * 1024 * 1024) {
      alert(`${file.name} 檔案過大，建議小於 10MB`);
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
      const context = canvas.getContext('2d');
      const viewport = page.getViewport({ scale: 0.3 });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvasContext: context, viewport }).promise;

      const previewDiv = document.createElement('div');
      previewDiv.className = 'preview-item';
      previewDiv.tabIndex = 0; // Make focusable
      previewDiv.appendChild(canvas);
      const title = document.createElement('p');
      title.textContent = file.name;
      previewDiv.appendChild(title);
      previewDiv.addEventListener('click', () => loadFullPDF(file));
      previewDiv.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          loadFullPDF(file);
        }
      });
      previewContainer.appendChild(previewDiv);
    } catch (error) {
      console.error(`無法載入 ${file.name}:`, error);
      alert(`無法載入 ${file.name}`);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  loading.classList.add('hidden');
});

// 載入完整 PDF 並啟用 Swiper 翻頁
async function loadFullPDF(file) {
  loading.classList.remove('hidden');
  pdfViewer.classList.remove('hidden');
  pdfSlides.innerHTML = '';
  const url = URL.createObjectURL(file);

  try {
    currentPDF = await pdfjsLib.getDocument(url).promise;
    if (currentPDF.numPages === 0) {
      alert(`${file.name} 沒有可顯示的頁面`);
      throw new Error('Empty PDF');
    }
    const totalPages = currentPDF.numPages;

    // Create placeholder slides
    for (let i = 1; i <= totalPages; i++) {
      const slide = document.createElement('div');
      slide.className = 'swiper-slide';
      slide.dataset.page = i;
      pdfSlides.appendChild(slide);
    }

    // Initialize Swiper
    const isMobile = window.innerWidth < 600;
    swiperInstance = new Swiper('.pdf-swiper', {
      effect: isMobile ? 'slide' : 'coverflow',
      grabCursor: true,
      centeredSlides: true,
      slidesPerView: 1,
      coverflowEffect: {
        rotate: 30,
        stretch: 0,
        depth: 100,
        modifier: 1,
        slideShadows: false,
      },
      navigation: {
        nextEl: '.swiper-button-next',
        prevEl: '.swiper-button-prev',
      },
      keyboard: { enabled: true },
      speed: 600,
      lazy: { loadPrevNext: true, loadPrevNextAmount: 1 },
      on: {
        slideChange: async (swiper) => {
          const activeSlide = swiper.slides[swiper.activeIndex];
          if (!activeSlide.querySelector('canvas')) {
            const pageNum = parseInt(activeSlide.dataset.page);
            const page = await currentPDF.getPage(pageNum);
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d');
            const scale = window.innerWidth < 600 ? 0.8 : 1.0;
            const viewport = page.getViewport({ scale });
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            await page.render({ canvasContext: context, viewport }).promise;
            activeSlide.appendChild(canvas);
          }
          prevPageBtn.disabled = swiper.isBeginning;
          nextPageBtn.disabled = swiper.isEnd;
        },
      },
    });

    // Render the first page
    const firstSlide = swiperInstance.slides[0];
    const page = await currentPDF.getPage(1);
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    const scale = window.innerWidth < 600 ? 0.8 : 1.0;
    const viewport = page.getViewport({ scale });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvasContext: context, viewport }).promise;
    firstSlide.appendChild(canvas);

    // Button controls
    prevPageBtn.onclick = () => swiperInstance.slidePrev();
    nextPageBtn.onclick = () => swiperInstance.slideNext();
  } catch (error) {
    console.error('載入 PDF 失敗:', error);
    alert('無法載入 PDF');
    pdfViewer.classList.add('hidden');
  } finally {
    URL.revokeObjectURL(url);
    loading.classList.add('hidden');
  }
}

// 關閉瀏覽器
closeViewerBtn.addEventListener('click', () => {
  pdfViewer.classList.add('hidden');
  pdfSlides.innerHTML = '';
  currentPDF = null;
  if (swiperInstance) {
    swiperInstance.destroy(true, true);
    swiperInstance = null;
  }
});
