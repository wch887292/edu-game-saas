// 晋江市虹启智信息咨询工作室
// 飞扬研发中心
// 负责人 吴赐虹

'use strict';

// M2 学生端闯关引擎：可在浏览器运行，也可被 Node 测试直接引入
(function (globalScope) {
  // 音标字符库：9 类常用符号，示例单词用于 Web Speech 播放
  const PHONETIC_LIBRARY = [
    { symbol: '/iː/', example: 'peach', label: '长音 i' },
    { symbol: '/e/', example: 'lemon', label: '短音 e' },
    { symbol: '/æ/', example: 'apple', label: '短音 a' },
    { symbol: '/ɒ/', example: 'orange', label: '短音 o' },
    { symbol: '/ʊ/', example: 'berry', label: '短音 u' },
    { symbol: '/ʌ/', example: 'melon', label: '中央短音' },
    { symbol: '/aɪ/', example: 'kiwi', label: '双元音 ai' },
    { symbol: '/p/', example: 'grape', label: '辅音 p' },
    { symbol: '/tʃ/', example: 'banana', label: '辅音 ch' },
  ];

  // 听音题与音标题的兜底干扰项，保证选项数量始终为 4
  const WORD_FALLBACKS = ['cat', 'dog', 'bird', 'fish', 'duck', 'frog'];
  const PHONETIC_FALLBACKS = ['/ɑː/', '/ɔː/', '/uː/', '/ɪ/', '/eə/', '/aʊ/'];

  // 随机打乱数组，返回新数组避免影响原数据
  function shuffle(values) {
    const items = [...values];
    for (let index = items.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
    }
    return items;
  }

  // 生成四选一选项：正确答案必须包含在选项中
  function buildOptions(correctValue, values, fallbacks) {
    const candidates = [...new Set(values.filter((value) => value && value !== correctValue))];
    const distractors = shuffle(candidates).slice(0, 3);
    fallbacks.forEach((fallback) => {
      if (distractors.length < 3 && fallback !== correctValue && !distractors.includes(fallback)) {
        distractors.push(fallback);
      }
    });
    return shuffle([correctValue, ...distractors]);
  }

  // 玩法一：显示中文释义，学生输入英文单词
  function createSpellingQuestion(word) {
    return {
      type: 'spelling',
      prompt: `中文释义：${word.zh}`,
      speechText: word.en,
      answer: word.en,
      options: null,
      word,
    };
  }

  // 玩法二：播放单词发音，四个英文选项选正确词
  function createListeningQuestion(word, words) {
    const optionValues = words.map((item) => item.en);
    return {
      type: 'listening',
      prompt: '听发音，选出正确的单词',
      speechText: word.en,
      answer: word.en,
      options: buildOptions(word.en, optionValues, WORD_FALLBACKS),
      word,
    };
  }

  // 玩法三：把音标符号和示例单词配对
  function createPhoneticQuestion(word, words) {
    const optionValues = words.map((item) => item.phonetic);
    return {
      type: 'phonetic',
      prompt: `“${word.en}” 对应的音标是？`,
      speechText: word.en,
      answer: word.phonetic,
      options: buildOptions(word.phonetic, optionValues, PHONETIC_FALLBACKS),
      word,
    };
  }

  // 按关卡类型出题
  function createQuestion(type, word, words) {
    if (type === 'spelling') {
      return createSpellingQuestion(word);
    }
    if (type === 'listening') {
      return createListeningQuestion(word, words);
    }
    if (type === 'phonetic') {
      return createPhoneticQuestion(word, words);
    }
    throw new Error(`不支持的玩法：${type}`);
  }

  // 根据词库和关卡批量生成题目
  function createLevelQuestions(level, words) {
    const questionCount = Math.min(level.questionCount || words.length, words.length);
    return words.slice(0, questionCount).map((word) => createQuestion(level.type, word, words));
  }

  // 每题 10 分，答错 0 分，得分限制在 0~100
  function calculateScore(correctCount, totalCount = 10) {
    const safeCorrect = Math.max(0, Math.min(totalCount, Number(correctCount) || 0));
    return Math.round(safeCorrect * 10);
  }

  // 星级规则：90 三星、70 两星、60 一星，其余零星
  function getStars(score) {
    const safeScore = Number(score) || 0;
    if (safeScore >= 90) return 3;
    if (safeScore >= 70) return 2;
    if (safeScore >= 60) return 1;
    return 0;
  }

  // 汇总一次闯关结果
  function calculateResult(answers, totalCount = answers.length) {
    const correctCount = answers.filter(Boolean).length;
    const score = calculateScore(correctCount, totalCount);
    return {
      correctCount,
      totalCount,
      score,
      stars: getStars(score),
    };
  }

  // 统一答案比较，避免大小写和空格影响判定
  function isAnswerCorrect(question, answer) {
    return String(answer || '').trim().toLowerCase() === String(question.answer || '').trim().toLowerCase();
  }

  // Web Speech API 播放；Node 测试环境没有 speechSynthesis 时安全返回 false
  function speakWord(text, rate = 0.7) {
    if (typeof globalScope.speechSynthesis === 'undefined' || typeof globalScope.SpeechSynthesisUtterance === 'undefined') {
      return false;
    }
    globalScope.speechSynthesis.cancel();
    const utterance = new globalScope.SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = rate;
    globalScope.speechSynthesis.speak(utterance);
    return true;
  }

  // 调用广告占位接口获取文案；广告 SDK 接入点见 requestRevival 内注释
  async function requestRevival(apiUrl = '/api/ad/serve') {
    // 广告 SDK 接入点：后续可把这里替换为第三方广告 SDK 的加载与展示流程
    const response = await fetch(apiUrl);
    const body = await response.json();
    if (!response.ok || body.code !== 0) {
      throw new Error(body.message || '广告获取失败');
    }
    return body.data;
  }

  const engine = {
    PHONETIC_LIBRARY,
    createQuestion,
    createSpellingQuestion,
    createListeningQuestion,
    createPhoneticQuestion,
    createLevelQuestions,
    calculateScore,
    getStars,
    calculateResult,
    isAnswerCorrect,
    speakWord,
    requestRevival,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = engine;
  }
  globalScope.StudentGame = engine;
}(typeof window !== 'undefined' ? window : globalThis));

// 浏览器 UI 逻辑：Node 引入时不会执行
if (typeof document !== 'undefined') {
  const state = {
    wordbooks: [],
    levels: [],
    currentWordbook: null,
    currentLevel: null,
    questions: [],
    answers: [],
    currentIndex: 0,
    locked: false,
    revived: false,
    homeworkCode: '',
  };

  // 本地直接打开 HTML 时，API 走本机 3000 端口
  const apiBase = window.location.protocol === 'file:' ? 'http://127.0.0.1:3000' : '';

  // M3 联动：老师端链接可带 homeworkCode，学生打开后自动填入作业码
  const homeworkCodeFromUrl = new URLSearchParams(window.location.search).get('homeworkCode');
  if (homeworkCodeFromUrl) {
    document.getElementById('homework-input').value = homeworkCodeFromUrl;
  }

  async function fetchJson(path, options = {}) {
    const response = await fetch(apiBase + path, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
    const body = await response.json();
    if (!response.ok || body.code !== 0) {
      throw new Error(body.message || '请求失败');
    }
    return body.data;
  }

  function showView(viewId) {
    document.querySelectorAll('.view').forEach((view) => view.classList.remove('active'));
    document.getElementById(viewId).classList.add('active');
  }

  function renderWordbookOptions() {
    const select = document.getElementById('wordbook-select');
    select.innerHTML = '';
    state.wordbooks.forEach((wordbook, index) => {
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = `${wordbook.name}（${wordbook.words.length} 词）`;
      select.appendChild(option);
    });
  }

  function renderLevels() {
    const list = document.getElementById('level-list');
    list.innerHTML = '';
    const typeNames = { spelling: '单词拼写', listening: '听音选词', phonetic: '音标配对' };
    state.levels.forEach((level) => {
      const button = document.createElement('button');
      button.className = 'level-card';
      button.innerHTML = `<strong>${level.name}</strong><span>${typeNames[level.type] || level.type}</span>开始挑战`;
      button.addEventListener('click', () => startLevel(level));
      list.appendChild(button);
    });
  }

  function renderPhoneticTool() {
    const list = document.getElementById('phonetic-list');
    list.innerHTML = '';
    StudentGame.PHONETIC_LIBRARY.forEach((item) => {
      const button = document.createElement('button');
      button.className = 'symbol-btn';
      button.textContent = item.symbol;
      button.title = item.label;
      button.addEventListener('click', () => StudentGame.speakWord(item.example));
      list.appendChild(button);
    });
  }

  async function loadMapData() {
    const tenantId = document.getElementById('tenant-input').value.trim() || '1';
    const className = document.getElementById('class-input').value.trim();
    const [wordbookData, levelData] = await Promise.all([
      fetchJson(`/api/wordbooks?tenantId=${encodeURIComponent(tenantId)}`),
      fetchJson(`/api/levels?tenantId=${encodeURIComponent(tenantId)}`),
    ]);
    state.levels = levelData;
    const data = wordbookData;
    state.wordbooks = className ? data.filter((item) => item.className === className) : data;
    if (!state.wordbooks.length) {
      state.wordbooks = data;
    }
    renderWordbookOptions();
    renderLevels();
    renderPhoneticTool();
  }

  function startLevel(level) {
    const wordbookIndex = Number(document.getElementById('wordbook-select').value) || 0;
    const wordbook = state.wordbooks[wordbookIndex];
    if (!wordbook) return;

    state.currentWordbook = wordbook;
    state.currentLevel = level;
    if (!level.questionCount) level.questionCount = wordbook.words.length;
    state.questions = StudentGame.createLevelQuestions(level, wordbook.words);
    state.answers = [];
    state.currentIndex = 0;
    state.revived = false;
    state.homeworkCode = document.getElementById('homework-input').value.trim();
    showView('quiz-view');
    renderQuestion();
  }

  function renderQuestion() {
    const question = state.questions[state.currentIndex];
    const progress = Math.round(((state.currentIndex + 1) / state.questions.length) * 100);
    document.getElementById('question-index').textContent = `第 ${state.currentIndex + 1} / ${state.questions.length} 题`;
    document.getElementById('score-label').textContent = `得分 ${StudentGame.calculateScore(state.answers.filter(Boolean).length, state.questions.length)}`;
    document.getElementById('progress-fill').style.width = `${progress}%`;
    document.getElementById('question-prompt').textContent = question.prompt;
    document.getElementById('feedback').textContent = '';
    document.getElementById('feedback').className = '';
    document.getElementById('next-btn').disabled = true;
    state.locked = false;

    const isSpelling = question.type === 'spelling';
    document.getElementById('input-box').style.display = isSpelling ? 'grid' : 'none';
    document.getElementById('speak-btn').style.display = isSpelling ? 'none' : 'block';
    document.getElementById('answer-input').value = '';

    const optionsBox = document.getElementById('options-box');
    optionsBox.innerHTML = '';
    (question.options || []).forEach((option) => {
      const button = document.createElement('button');
      button.className = 'option-btn';
      button.textContent = option;
      button.addEventListener('click', () => handleAnswer(option));
      optionsBox.appendChild(button);
    });

    if (question.type === 'listening') {
      StudentGame.speakWord(question.speechText);
    }
  }

  function handleAnswer(answer) {
    if (state.locked) return;
    state.locked = true;
    const question = state.questions[state.currentIndex];
    const correct = StudentGame.isAnswerCorrect(question, answer);
    state.answers.push(correct);

    const feedback = document.getElementById('feedback');
    feedback.textContent = correct ? '回答正确，加 10 分！' : `答错了，正确答案：${question.answer}`;
    feedback.className = correct ? 'success' : 'error';

    document.querySelectorAll('.option-btn').forEach((button) => {
      if (button.textContent === question.answer) button.classList.add('correct');
      if (!correct && button.textContent === answer) button.classList.add('wrong');
    });
    document.getElementById('next-btn').disabled = false;
  }

  async function finishLevel() {
    const result = StudentGame.calculateResult(state.answers, state.questions.length);
    // M3 联动：把答错的具体单词随闯关记录上报，供老师看板统计错误 TOP 榜
    const wrongWords = state.questions
      .map((question, index) => (state.answers[index] ? null : question.word && question.word.en))
      .filter(Boolean);
    document.getElementById('stars').textContent = '⭐'.repeat(result.stars) + '☆'.repeat(3 - result.stars);
    document.getElementById('result-score').textContent = `得分：${result.score} 分`;
    document.getElementById('result-message').textContent = result.score >= 60 ? '闯关成功，继续加油！' : '闯关失败，可以看广告复活。';
    showView('result-view');

    try {
      await fetchJson('/api/play-records', {
        method: 'POST',
        body: JSON.stringify({
          userId: document.getElementById('student-input').value.trim() || 'student-1',
          tenantId: Number(document.getElementById('tenant-input').value) || 1,
          wordbookId: state.currentWordbook ? state.currentWordbook.id : null,
          levelId: state.currentLevel ? state.currentLevel.id : null,
          homeworkCode: state.homeworkCode || null,
          score: result.score,
          stars: result.stars,
          answers: state.answers,
          wrongWords,
        }),
      });
    } catch (error) {
      document.getElementById('result-message').textContent = '记录上报失败，请稍后重试。';
    }

    // 闯关失败时拉取广告占位文案并弹出复活弹窗
    if (result.score < 60) {
      const ad = await StudentGame.requestRevival(apiBase + '/api/ad/serve');
      document.getElementById('ad-title').textContent = ad.title;
      document.getElementById('ad-content').textContent = ad.content;
      document.getElementById('revive-btn').textContent = ad.actionText;
      document.getElementById('ad-modal').classList.remove('hidden');
    }
  }

  document.getElementById('reload-btn').addEventListener('click', loadMapData);
  document.getElementById('back-map').addEventListener('click', () => showView('map-view'));
  document.getElementById('speak-btn').addEventListener('click', () => {
    StudentGame.speakWord(state.questions[state.currentIndex].speechText);
  });
  document.getElementById('submit-answer').addEventListener('click', () => {
    handleAnswer(document.getElementById('answer-input').value);
  });
  document.getElementById('answer-input').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') handleAnswer(document.getElementById('answer-input').value);
  });
  document.getElementById('next-btn').addEventListener('click', () => {
    if (state.currentIndex + 1 < state.questions.length) {
      state.currentIndex += 1;
      renderQuestion();
    } else {
      finishLevel();
    }
  });
  document.getElementById('retry-btn').addEventListener('click', () => startLevel(state.currentLevel));
  document.getElementById('map-btn').addEventListener('click', () => showView('map-view'));
  document.getElementById('revive-btn').addEventListener('click', () => {
    document.getElementById('ad-modal').classList.add('hidden');
    state.revived = true;
    startLevel(state.currentLevel);
  });

  loadMapData();
}
