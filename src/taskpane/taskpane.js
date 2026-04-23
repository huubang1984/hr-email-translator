/* ==========================================================================
   HR Email Translator - Main Logic (v2.0)
   Bổ sung: Gemini API · Glossary HCNS · Template phản hồi · Lịch sử dịch
   ========================================================================== */

// ==========================================================================
// STORAGE KEYS (localStorage — tránh trộn lẫn với add-in khác)
// ==========================================================================
const STORAGE = {
    provider:       'hrtrans.provider',
    geminiKey:      'hrtrans.gemini.key',
    geminiModel:    'hrtrans.gemini.model',
    googleKey:      'hrtrans.google.key',
    libreKey:       'hrtrans.libre.key',
    glossaryUser:   'hrtrans.glossary.user',
    history:        'hrtrans.history',
    piiMode:        'hrtrans.pii.mode'
};

// ==========================================================================
// CẤU HÌNH PROVIDER — defaults; người dùng override qua Settings
// ==========================================================================
const TRANSLATION_CONFIG = {
    provider: localStorage.getItem(STORAGE.provider) || 'mymemory',
    contactEmail: 'hr@takagi-vn.com',

    providers: {
        mymemory: {
            endpoint: 'https://api.mymemory.translated.net/get'
        },
        libre: {
            endpoint: 'https://libretranslate.com/translate',
            apiKey: localStorage.getItem(STORAGE.libreKey) || ''
        },
        google: {
            endpoint: 'https://translation.googleapis.com/language/translate/v2',
            apiKey: localStorage.getItem(STORAGE.googleKey) || ''
        },
        gemini: {
            // Sử dụng generateContent trên model 2.0-flash (nhanh, rẻ, đủ cho email)
            endpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
            model:   localStorage.getItem(STORAGE.geminiModel) || 'gemini-2.0-flash',
            apiKey:  localStorage.getItem(STORAGE.geminiKey)   || ''
        }
    }
};

// ==========================================================================
// GLOSSARY HCNS — từ điển thuật ngữ chuyên ngành HR/nhân sự
// Được inject vào prompt Gemini, và dùng post-process cho MyMemory/Libre
// Keys: lower-case source term (JA hoặc EN). Values: bản dịch VI chính xác.
// ==========================================================================
const GLOSSARY_BUILTIN = {
    // ---- Tiếng Nhật ----
    '人事部':             'Phòng Nhân sự (HCNS)',
    '人事':               'Nhân sự',
    '採用':               'Tuyển dụng',
    '面接':               'Phỏng vấn',
    '一次面接':           'Phỏng vấn vòng 1',
    '二次面接':           'Phỏng vấn vòng 2',
    '最終面接':           'Phỏng vấn vòng cuối',
    '応募者':             'Ứng viên',
    '候補者':             'Ứng viên',
    '履歴書':             'Sơ yếu lý lịch (CV)',
    '職務経歴書':         'Hồ sơ kinh nghiệm làm việc',
    '内定':               'Thư mời làm việc chính thức',
    '内定通知':           'Thông báo nhận việc',
    '入社':               'Nhập công ty / ngày vào làm',
    '入社日':             'Ngày nhận việc',
    '退職':               'Thôi việc',
    '退職届':             'Đơn xin thôi việc',
    '退職金':             'Trợ cấp thôi việc',
    '有給休暇':           'Nghỉ phép có lương',
    '有休':               'Nghỉ phép',
    '産休':               'Nghỉ thai sản',
    '育休':               'Nghỉ chăm con',
    '労働契約':           'Hợp đồng lao động',
    '雇用契約':           'Hợp đồng tuyển dụng',
    '試用期間':           'Thời gian thử việc',
    '正社員':             'Nhân viên chính thức',
    '契約社員':           'Nhân viên hợp đồng',
    '派遣社員':           'Nhân viên phái cử',
    '給与':               'Lương',
    '賞与':               'Thưởng',
    'ボーナス':           'Thưởng',
    '残業':               'Làm thêm giờ',
    '残業代':             'Tiền làm thêm giờ',
    '社会保険':           'Bảo hiểm xã hội',
    '健康保険':           'Bảo hiểm y tế',
    '厚生年金':           'Bảo hiểm hưu trí',
    '雇用保険':           'Bảo hiểm thất nghiệp',
    '労災保険':           'Bảo hiểm tai nạn lao động',
    '就業規則':           'Nội quy lao động',
    '人事評価':           'Đánh giá nhân sự',
    '昇給':               'Tăng lương',
    '昇進':               'Thăng chức',
    '配属':               'Phân công công tác',
    '異動':               'Điều chuyển',
    '出向':               'Biệt phái',
    '転勤':               'Chuyển công tác',
    '研修':               'Đào tạo',
    'オンボーディング':   'Hội nhập (onboarding)',
    'タカギベトナム':     'Takagi Việt Nam',
    'お疲れ様です':       'Xin chào (lời chào chuẩn trong công việc)',
    'お世話になっております': 'Xin chào, cảm ơn quý công ty đã hợp tác',

    // ---- Tiếng Anh ----
    'human resources':    'Nhân sự (HCNS)',
    'hr department':      'Phòng Nhân sự',
    'recruitment':        'Tuyển dụng',
    'interview':          'Phỏng vấn',
    'first interview':    'Phỏng vấn vòng 1',
    'final interview':    'Phỏng vấn vòng cuối',
    'candidate':          'Ứng viên',
    'applicant':          'Ứng viên',
    'resume':             'Sơ yếu lý lịch',
    'curriculum vitae':   'Sơ yếu lý lịch',
    'cv':                 'CV',
    'job description':    'Mô tả công việc',
    'offer letter':       'Thư mời làm việc',
    'employment contract':'Hợp đồng lao động',
    'probation':          'Thử việc',
    'probation period':   'Thời gian thử việc',
    'full-time employee': 'Nhân viên chính thức',
    'contract employee':  'Nhân viên hợp đồng',
    'salary':             'Lương',
    'wage':               'Lương',
    'bonus':              'Thưởng',
    'overtime':           'Làm thêm giờ',
    'overtime pay':       'Tiền làm thêm giờ',
    'social insurance':   'Bảo hiểm xã hội',
    'health insurance':   'Bảo hiểm y tế',
    'unemployment insurance': 'Bảo hiểm thất nghiệp',
    'annual leave':       'Nghỉ phép năm',
    'paid leave':         'Nghỉ phép có lương',
    'maternity leave':    'Nghỉ thai sản',
    'paternity leave':    'Nghỉ chăm con (của chồng)',
    'sick leave':         'Nghỉ ốm',
    'performance review': 'Đánh giá hiệu suất',
    'performance appraisal': 'Đánh giá hiệu suất',
    'promotion':          'Thăng chức',
    'salary increase':    'Tăng lương',
    'salary raise':       'Tăng lương',
    'resignation':        'Thôi việc',
    'termination':        'Chấm dứt hợp đồng',
    'onboarding':         'Hội nhập nhân viên mới',
    'training':           'Đào tạo',
    'labor code':         'Bộ luật Lao động',
    'labor contract':     'Hợp đồng lao động'
};

// Người dùng có thể thêm thuật ngữ riêng (qua UI Settings)
function loadUserGlossary() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE.glossaryUser) || '{}');
    } catch {
        return {};
    }
}

function saveUserGlossary(obj) {
    localStorage.setItem(STORAGE.glossaryUser, JSON.stringify(obj));
}

function mergedGlossary() {
    return { ...GLOSSARY_BUILTIN, ...loadUserGlossary() };
}

// ==========================================================================
// TEMPLATES — các mẫu phản hồi HR thường gặp
// ==========================================================================
const TEMPLATES = [
    {
        id: 'ack-cv',
        title: 'Xác nhận đã nhận hồ sơ',
        icon: '📥',
        body:
`Kính gửi anh/chị [Họ tên ứng viên],

Cảm ơn anh/chị đã quan tâm và gửi hồ sơ ứng tuyển đến Takagi Việt Nam.
Chúng tôi đã nhận được hồ sơ của anh/chị và đang tiến hành xem xét.

Phòng HCNS sẽ phản hồi kết quả trong vòng 5 ngày làm việc kể từ ngày hôm nay.
Rất mong anh/chị vui lòng chờ thông báo từ chúng tôi.

Trân trọng,
Phòng HCNS
Takagi Việt Nam`
    },
    {
        id: 'invite-interview',
        title: 'Mời phỏng vấn',
        icon: '📅',
        body:
`Kính gửi anh/chị [Họ tên ứng viên],

Rất vui được thông báo rằng hồ sơ của anh/chị đã qua vòng xét duyệt ban đầu.
Chúng tôi trân trọng mời anh/chị tham dự buổi phỏng vấn với thông tin sau:

• Thời gian: [ngày/giờ]
• Địa điểm: Takagi Việt Nam, [địa chỉ]
• Người phỏng vấn: [Tên & chức vụ]
• Hình thức: [Trực tiếp / Online qua Teams]

Vui lòng xác nhận lịch hẹn bằng cách trả lời email này. Nếu thời gian trên không phù hợp, hãy đề xuất khung giờ thay thế trong vòng 3 ngày tới.

Trân trọng,
Phòng HCNS
Takagi Việt Nam`
    },
    {
        id: 'reject-candidate',
        title: 'Thông báo kết quả không phù hợp',
        icon: '✉️',
        body:
`Kính gửi anh/chị [Họ tên ứng viên],

Cảm ơn anh/chị đã dành thời gian tham gia quy trình tuyển dụng tại Takagi Việt Nam.

Sau khi xem xét kỹ, chúng tôi rất tiếc phải thông báo rằng hồ sơ của anh/chị chưa thực sự phù hợp với vị trí lần này. Đây là quyết định khó khăn khi chúng tôi đã nhận được nhiều ứng viên xuất sắc.

Chúng tôi đánh giá cao sự quan tâm của anh/chị và lưu hồ sơ cho các cơ hội trong tương lai. Chúc anh/chị sớm tìm được công việc mong muốn.

Trân trọng,
Phòng HCNS
Takagi Việt Nam`
    },
    {
        id: 'offer-letter',
        title: 'Thư mời làm việc (Offer)',
        icon: '🎉',
        body:
`Kính gửi anh/chị [Họ tên ứng viên],

Chúc mừng anh/chị đã vượt qua các vòng phỏng vấn. Takagi Việt Nam hân hạnh đề nghị anh/chị gia nhập công ty với các thông tin sau:

• Vị trí: [Chức danh]
• Bộ phận: [Phòng ban]
• Ngày bắt đầu dự kiến: [ngày]
• Thời gian thử việc: 2 tháng
• Các điều khoản chi tiết sẽ được trao đổi trực tiếp khi ký hợp đồng.

Vui lòng phản hồi xác nhận trong vòng 5 ngày làm việc. Chúng tôi rất mong được chào đón anh/chị tại Takagi Việt Nam.

Trân trọng,
Phòng HCNS
Takagi Việt Nam`
    },
    {
        id: 'leave-notice',
        title: 'Thông báo nghỉ (phép / ốm / lễ)',
        icon: '🗓️',
        body:
`Kính gửi anh/chị [người nhận],

Tôi xin thông báo về việc nghỉ như sau:

• Loại: [Phép năm / Nghỉ ốm / Nghỉ lễ / Nghỉ việc riêng]
• Thời gian: từ [ngày bắt đầu] đến [ngày kết thúc]
• Lý do: [ngắn gọn]
• Người thay thế / phụ trách công việc: [tên]

Trong thời gian nghỉ, nếu có việc gấp, vui lòng liên hệ [người phụ trách thay thế].
Rất mong anh/chị thông cảm và sắp xếp.

Trân trọng,
[Họ tên]`
    },
    {
        id: 'welcome-newbie',
        title: 'Chào mừng nhân viên mới',
        icon: '👋',
        body:
`Kính gửi anh/chị [Tên nhân viên mới],

Thay mặt toàn thể Takagi Việt Nam, Phòng HCNS xin gửi lời chào mừng nồng nhiệt nhất đến anh/chị.

Buổi định hướng (onboarding) sẽ diễn ra vào [ngày/giờ] tại [địa điểm]. Vui lòng chuẩn bị các giấy tờ sau:

• Bản sao CCCD (công chứng)
• Bản sao bằng cấp (công chứng)
• 2 ảnh 3×4
• Sổ bảo hiểm xã hội (nếu có)

Mọi thắc mắc xin liên hệ trực tiếp Phòng HCNS.

Chúc anh/chị khởi đầu thuận lợi tại Takagi!

Trân trọng,
Phòng HCNS`
    }
];

// ==========================================================================
// HISTORY — 50 bản dịch gần nhất
// ==========================================================================
const HISTORY_MAX = 50;

function loadHistory() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE.history) || '[]');
    } catch {
        return [];
    }
}

function saveHistoryEntry(entry) {
    const list = loadHistory();
    // entry: { id, timestamp, sourceLang, targetLang, sourceText, translatedText, provider, kind }
    list.unshift(entry);
    if (list.length > HISTORY_MAX) list.length = HISTORY_MAX;
    localStorage.setItem(STORAGE.history, JSON.stringify(list));
}

function clearHistory() {
    localStorage.removeItem(STORAGE.history);
}

// ==========================================================================
// CẤU HÌNH PHÁT HIỆN PII
// ==========================================================================
const PII_CONFIG = {
    enabled: true,
    mode: localStorage.getItem(STORAGE.piiMode) || 'balanced',
    rememberChoice: true,

    patterns: {
        cccd: {
            label: 'Số CCCD/CMND',
            severity: 'high',
            regex: /\b(?:0\d{11}|\d{9})\b/g,
            validate: (match) => {
                if (match.length === 9 && match.startsWith('0')) return false;
                if (/^(\d)\1{8,}$/.test(match)) return false;
                if (match === '123456789' || match === '012345678901') return false;
                return true;
            }
        },
        phone: {
            label: 'Số điện thoại',
            severity: 'low',
            regex: /(?:\+84|84|0)(?:3[2-9]|5[268 9]|7[06-9]|8[1-9]|9\d)\d{7}\b/g,
            validate: () => true
        },
        bankAccount: {
            label: 'Số tài khoản ngân hàng',
            severity: 'high',
            regex: /(?:STK|Số\s*(?:tài\s*khoản|TK)|口座番号|Account\s*(?:No|Number))[\s:.\-]*([0-9][\s-]?){8,19}/gi,
            validate: () => true
        },
        salary: {
            label: 'Thông tin lương/thu nhập',
            severity: 'high',
            regex: /(?:lương|salary|給与|給料|thu\s*nhập|income|年収|月収|bonus|thưởng)[^.\n]{0,50}?(?:[0-9,.]+\s*(?:triệu|tr|million|VND|USD|JPY|円|\$|万|yen))/gi,
            validate: () => true
        },
        money: {
            label: 'Số tiền lớn',
            severity: 'medium',
            regex: /\b[0-9]{1,3}(?:[.,][0-9]{3}){2,}\s*(?:VND|đ|円|yen|USD|\$)|(?:[0-9]+(?:[.,][0-9]+)?)\s*(?:triệu|tỷ|万円|億円)\b/gi,
            validate: () => true
        },
        medical: {
            label: 'Thông tin y tế',
            severity: 'high',
            regex: /\b(?:bệnh\s*án|hồ\s*sơ\s*y\s*tế|chẩn\s*đoán|diagnosis|medical\s*record|病歴|診断|bảo\s*hiểm\s*y\s*tế|HIV|ung\s*thư|cancer|tâm\s*thần|mental\s*(?:health|illness)|psychiatric)\b/gi,
            validate: () => true
        },
        performance: {
            label: 'Đánh giá/kỷ luật cá nhân',
            severity: 'medium',
            regex: /\b(?:đánh\s*giá\s*(?:hiệu\s*suất|năng\s*lực|nhân\s*viên)|performance\s*review|人事評価|査定|kỷ\s*luật|sa\s*thải|terminate|dismissal|懲戒|解雇)\b/gi,
            validate: () => true
        },
        personalEmail: {
            label: 'Email cá nhân',
            severity: 'low',
            regex: /\b[\w.+-]+@(?:gmail|yahoo|hotmail|outlook|icloud)\.[a-z]{2,}\b/gi,
            validate: () => true
        }
    }
};

let piiBypassGranted = false;

// ==========================================================================
// OFFICE.JS INIT
// ==========================================================================
Office.onReady((info) => {
    if (info.host === Office.HostType.Outlook) {
        initializeApp();
    }
});

function initializeApp() {
    setupTabs();
    setupEventListeners();
    renderTemplates();
    renderHistory();
    renderSettings();
    loadCurrentEmailMeta();
}

// ==========================================================================
// TAB SWITCHING
// ==========================================================================
function setupTabs() {
    const tabButtons = document.querySelectorAll('.tab-button');
    const tabPanels  = document.querySelectorAll('.tab-panel');

    tabButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const target = btn.dataset.tab;
            tabButtons.forEach(b => b.classList.remove('active'));
            tabPanels.forEach(p => p.classList.remove('active'));
            btn.classList.add('active');
            const panel = document.getElementById(`panel-${target}`);
            if (panel) panel.classList.add('active');
            if (target === 'history') renderHistory();
        });
    });
}

// ==========================================================================
// EVENT LISTENERS
// ==========================================================================
function setupEventListeners() {
    const btn = (id) => document.getElementById(id);

    btn('btn-translate-email')   && btn('btn-translate-email').addEventListener('click', translateCurrentEmail);
    btn('btn-refresh')           && btn('btn-refresh').addEventListener('click', loadCurrentEmailMeta);
    btn('btn-translate-compose') && btn('btn-translate-compose').addEventListener('click', translateComposeText);
    btn('btn-insert-reply')      && btn('btn-insert-reply').addEventListener('click', insertIntoReply);
    btn('btn-settings')          && btn('btn-settings').addEventListener('click', openSettings);
    btn('btn-settings-close')    && btn('btn-settings-close').addEventListener('click', closeSettings);
    btn('btn-settings-save')     && btn('btn-settings-save').addEventListener('click', saveSettings);
    btn('btn-history-clear')     && btn('btn-history-clear').addEventListener('click', () => {
        if (confirm('Xoá toàn bộ lịch sử dịch?')) {
            clearHistory();
            renderHistory();
            showToast('Đã xoá lịch sử', 'success');
        }
    });
    btn('btn-glossary-add')      && btn('btn-glossary-add').addEventListener('click', addGlossaryTerm);

    // Lang chooser trong tab compose
    document.querySelectorAll('#panel-compose .lang-option').forEach(b => {
        b.addEventListener('click', () => {
            document.querySelectorAll('#panel-compose .lang-option')
                .forEach(x => x.classList.remove('active'));
            b.classList.add('active');
            const lang = b.dataset.lang;
            const txt  = lang === 'ja' ? 'Dịch sang tiếng Nhật' : 'Dịch sang tiếng Anh';
            const el   = document.querySelector('#btn-translate-compose .btn-text');
            if (el) el.textContent = txt;
        });
    });

    // Copy buttons (delegate)
    document.querySelectorAll('.copy-btn').forEach(b => {
        b.addEventListener('click', () => {
            const targetId = b.dataset.target;
            const el = document.getElementById(targetId);
            if (el) copyToClipboard(el.innerText);
        });
    });

    // Counter
    const compose = btn('compose-input');
    if (compose) {
        compose.addEventListener('input', () => {
            btn('char-count').textContent = compose.value.length;
        });
    }

    // PII modal
    btn('btn-pii-cancel')   && btn('btn-pii-cancel').addEventListener('click', () => hidePIIModal(false));
    btn('btn-pii-proceed')  && btn('btn-pii-proceed').addEventListener('click', () => hidePIIModal(true));
}

// ==========================================================================
// ĐỌC EMAIL HIỆN TẠI
// ==========================================================================
function loadCurrentEmailMeta() {
    const item = Office.context.mailbox && Office.context.mailbox.item;
    if (!item) {
        setText('meta-from',    '(Không có email)');
        setText('meta-subject', '—');
        return;
    }

    if (item.from) {
        const name = item.from.displayName || item.from.emailAddress || '—';
        const addr = item.from.emailAddress || '';
        setText('meta-from', name + (addr && addr !== name ? ` <${addr}>` : ''));
    } else {
        setText('meta-from', '(Email mới - chưa gửi)');
    }
    setText('meta-subject', item.subject || '—');
}

// ==========================================================================
// DỊCH EMAIL ĐANG ĐỌC
// ==========================================================================
async function translateCurrentEmail() {
    const item = Office.context.mailbox && Office.context.mailbox.item;
    if (!item) return showToast('Không tìm thấy email', 'error');

    showLoading('Đang đọc nội dung email...');
    try {
        const body    = await getBodyAsync(item, Office.CoercionType.Text);
        const subject = item.subject || '';

        if (!body || !body.trim()) {
            hideLoading();
            return showToast('Email không có nội dung', 'error');
        }

        showLoading('Đang phát hiện ngôn ngữ...');
        const sourceLang = detectLanguage(body + ' ' + subject);
        updateLanguageBadge(sourceLang);

        if (sourceLang === 'vi') {
            hideLoading();
            setText('translated-subject', subject);
            setText('translated-body', body);
            return showToast('Email đã ở tiếng Việt', 'success');
        }

        hideLoading();
        const cleanBody = cleanEmailBody(body);
        const canProceed = await checkPIIBeforeTranslate(subject + '\n' + cleanBody);
        if (!canProceed) return showToast('Đã hủy dịch', '');

        showLoading('Đang dịch chủ đề...');
        const transSubject = subject ? await translateText(subject, sourceLang, 'vi') : '—';
        setText('translated-subject', transSubject);

        showLoading('Đang dịch nội dung...');
        const transBody = await translateLongText(cleanBody, sourceLang, 'vi');
        setText('translated-body', transBody);

        hideLoading();
        showToast('Dịch hoàn tất', 'success');

        saveHistoryEntry({
            id: Date.now(),
            timestamp: new Date().toISOString(),
            sourceLang, targetLang: 'vi',
            sourceText: subject + '\n\n' + cleanBody,
            translatedText: transSubject + '\n\n' + transBody,
            provider: TRANSLATION_CONFIG.provider,
            kind: 'incoming'
        });

    } catch (err) {
        console.error(err);
        hideLoading();
        showToast('Lỗi khi dịch: ' + err.message, 'error');
    }
}

// ==========================================================================
// DỊCH KHI SOẠN
// ==========================================================================
async function translateComposeText() {
    const input = (document.getElementById('compose-input').value || '').trim();
    if (!input) return showToast('Vui lòng nhập nội dung tiếng Việt', 'error');

    const canProceed = await checkPIIBeforeTranslate(input);
    if (!canProceed) return showToast('Đã hủy dịch', '');

    const targetLang = document.querySelector('#panel-compose .lang-option.active').dataset.lang;
    const label = targetLang === 'ja' ? 'tiếng Nhật' : 'tiếng Anh';

    showLoading(`Đang dịch sang ${label}...`);
    try {
        const translated = await translateLongText(input, 'vi', targetLang);
        setText('compose-output', translated);
        hideLoading();
        showToast('Dịch hoàn tất', 'success');

        saveHistoryEntry({
            id: Date.now(),
            timestamp: new Date().toISOString(),
            sourceLang: 'vi', targetLang,
            sourceText: input, translatedText: translated,
            provider: TRANSLATION_CONFIG.provider,
            kind: 'compose'
        });
    } catch (err) {
        console.error(err);
        hideLoading();
        showToast('Lỗi khi dịch: ' + err.message, 'error');
    }
}

// ==========================================================================
// INSERT INTO REPLY
// ==========================================================================
function insertIntoReply() {
    const output = document.getElementById('compose-output').innerText.trim();
    if (!output || output === 'Kết quả sẽ hiện ở đây') {
        return showToast('Chưa có nội dung đã dịch', 'error');
    }
    const item = Office.context.mailbox && Office.context.mailbox.item;
    if (!item) return showToast('Không có email đích', 'error');

    if (item.body && typeof item.body.setSelectedDataAsync === 'function') {
        item.body.setSelectedDataAsync(
            output,
            { coercionType: Office.CoercionType.Text },
            (r) => {
                if (r.status === Office.AsyncResultStatus.Succeeded) {
                    showToast('Đã chèn vào email', 'success');
                } else {
                    showToast('Không chèn được. Hãy mở reply trước.', 'error');
                }
            }
        );
    } else if (item.displayReplyForm) {
        item.displayReplyForm({ htmlBody: output.replace(/\n/g, '<br>') });
        showToast('Đã mở cửa sổ reply', 'success');
    } else {
        copyToClipboard(output);
        showToast('Đã copy. Paste vào email.', 'success');
    }
}

// ==========================================================================
// OFFICE HELPERS
// ==========================================================================
function getBodyAsync(item, coercionType) {
    return new Promise((resolve, reject) => {
        item.body.getAsync(coercionType, (r) => {
            if (r.status === Office.AsyncResultStatus.Succeeded) resolve(r.value);
            else reject(new Error((r.error && r.error.message) || 'Không đọc được email'));
        });
    });
}

function cleanEmailBody(body) {
    let c = body;
    [
        /^-{2,}\s*Original Message\s*-{2,}[\s\S]*$/mi,
        /^On .+ wrote:[\s\S]*$/mi,
        /^From:.*\nSent:.*\nTo:.*[\s\S]*$/mi,
        /^差出人:[\s\S]*$/mi,
        /^\s*>.*$/gm
    ].forEach(p => c = c.replace(p, ''));
    return c.replace(/\n{3,}/g, '\n\n').trim();
}

// ==========================================================================
// DETECT LANGUAGE (client-side, heuristic)
// ==========================================================================
function detectLanguage(text) {
    if (!text) return 'unknown';
    const sample = text.substring(0, 500);
    if (/[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/.test(sample)) return 'ja';
    const vi = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴĐ]/;
    if (vi.test(sample)) return 'vi';
    return 'en';
}

function updateLanguageBadge(lang) {
    const el = document.getElementById('meta-language');
    if (!el) return;
    const labels = {
        ja: '🇯🇵 Tiếng Nhật',
        en: '🇬🇧 Tiếng Anh',
        vi: '🇻🇳 Tiếng Việt',
        unknown: 'Không xác định'
    };
    el.textContent = labels[lang] || lang;
    el.classList.add('detected');
}

// ==========================================================================
// TRANSLATION DISPATCHER
// ==========================================================================
async function translateText(text, sourceLang, targetLang) {
    if (!text || !text.trim()) return '';
    const provider = TRANSLATION_CONFIG.provider;

    if (provider === 'gemini')   return await translateWithGemini(text, sourceLang, targetLang);
    if (provider === 'mymemory') return applyGlossaryPost(await translateWithMyMemory(text, sourceLang, targetLang), targetLang);
    if (provider === 'libre')    return applyGlossaryPost(await translateWithLibre(text, sourceLang, targetLang), targetLang);
    if (provider === 'google')   return applyGlossaryPost(await translateWithGoogle(text, sourceLang, targetLang), targetLang);
    throw new Error('Provider không hợp lệ: ' + provider);
}

// ---- MyMemory (free, mặc định) ----
async function translateWithMyMemory(text, src, tgt) {
    const url = new URL(TRANSLATION_CONFIG.providers.mymemory.endpoint);
    url.searchParams.set('q', text);
    url.searchParams.set('langpair', `${src}|${tgt}`);
    if (TRANSLATION_CONFIG.contactEmail) {
        url.searchParams.set('de', TRANSLATION_CONFIG.contactEmail);
    }
    const res = await fetch(url.toString());
    if (!res.ok) throw new Error(`MyMemory lỗi ${res.status}`);
    const data = await res.json();
    if (data.responseStatus !== 200 && data.responseStatus !== '200') {
        throw new Error(data.responseDetails || 'MyMemory trả lỗi');
    }
    return (data.responseData && data.responseData.translatedText) || '';
}

// ---- LibreTranslate ----
async function translateWithLibre(text, src, tgt) {
    const body = { q: text, source: src, target: tgt, format: 'text' };
    if (TRANSLATION_CONFIG.providers.libre.apiKey) {
        body.api_key = TRANSLATION_CONFIG.providers.libre.apiKey;
    }
    const res = await fetch(TRANSLATION_CONFIG.providers.libre.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error(`LibreTranslate lỗi ${res.status}`);
    const data = await res.json();
    return data.translatedText || '';
}

// ---- Google Cloud Translation v2 ----
async function translateWithGoogle(text, src, tgt) {
    const url = new URL(TRANSLATION_CONFIG.providers.google.endpoint);
    url.searchParams.set('key', TRANSLATION_CONFIG.providers.google.apiKey);
    const res = await fetch(url.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: text, source: src, target: tgt, format: 'text' })
    });
    if (!res.ok) throw new Error(`Google Translate lỗi ${res.status}`);
    const data = await res.json();
    return (data.data && data.data.translations && data.data.translations[0] && data.data.translations[0].translatedText) || '';
}

// ---- Google Gemini API (generateContent) ----
async function translateWithGemini(text, src, tgt) {
    const cfg = TRANSLATION_CONFIG.providers.gemini;
    if (!cfg.apiKey) throw new Error('Chưa cấu hình Gemini API key (vào ⚙️ Cài đặt)');

    const langName = { ja: 'tiếng Nhật', en: 'tiếng Anh', vi: 'tiếng Việt' };
    const srcLbl = langName[src] || src;
    const tgtLbl = langName[tgt] || tgt;

    // Inject glossary: gợi ý các cặp liên quan đến nội dung
    const glossary = mergedGlossary();
    const relevantTerms = [];
    const lowerText = text.toLowerCase();
    for (const [source, target] of Object.entries(glossary)) {
        if (text.includes(source) || lowerText.includes(source.toLowerCase())) {
            relevantTerms.push(`"${source}" → "${target}"`);
        }
        if (relevantTerms.length >= 30) break;
    }

    const systemPrompt =
`Bạn là một trợ lý dịch thuật chuyên ngành Nhân sự (HR/HCNS) tại Takagi Việt Nam - công ty Nhật Bản tại Việt Nam.

Nhiệm vụ: Dịch văn bản từ ${srcLbl} sang ${tgtLbl}.

QUY TẮC BẮT BUỘC:
1. Giữ giọng văn trang trọng, chuyên nghiệp, phù hợp môi trường công sở Nhật-Việt.
2. Khi dịch sang tiếng Việt: dùng "anh/chị", "quý công ty", tránh xưng hô suồng sã.
3. Khi dịch sang tiếng Nhật: dùng thể lịch sự (敬語 khi phù hợp, です・ます là tối thiểu).
4. Khi dịch sang tiếng Anh: dùng business English trung lập.
5. Giữ nguyên định dạng xuống dòng, đoạn văn.
6. KHÔNG thêm giải thích, chú thích, hoặc câu mở đầu/kết thúc không có trong bản gốc.
7. CHỈ trả về văn bản đã dịch, không kèm bất cứ thứ gì khác.
${relevantTerms.length > 0 ? `\nTỪ ĐIỂN CHUYÊN NGÀNH bắt buộc dùng khi gặp:\n${relevantTerms.join('\n')}` : ''}`;

    const endpoint = `${cfg.endpoint}/${cfg.model}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const payload = {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: text }] }],
        generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 2048,
            responseMimeType: 'text/plain'
        }
    };

    const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });

    if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Gemini API lỗi ${res.status}: ${errText.substring(0, 200)}`);
    }
    const data = await res.json();
    const out =
        data.candidates && data.candidates[0] &&
        data.candidates[0].content && data.candidates[0].content.parts &&
        data.candidates[0].content.parts[0] && data.candidates[0].content.parts[0].text;
    if (!out) throw new Error('Gemini trả về trống');
    return out.trim();
}

// Áp dụng glossary sau khi dịch (cho MyMemory/Libre/Google) — thay thế thuật ngữ chưa chuẩn.
// Chỉ áp dụng khi target = vi (glossary đang là X→VI).
function applyGlossaryPost(translated, targetLang) {
    if (targetLang !== 'vi' || !translated) return translated;
    const glossary = mergedGlossary();
    let out = translated;
    for (const [source, target] of Object.entries(glossary)) {
        // Thay thế đơn giản dạng word-boundary cho EN; với JA không cần boundary
        if (/^[a-z]/i.test(source)) {
            const re = new RegExp(`\\b${source.replace(/[.*+?^${}()|[\\]\\\\]/g,'\\\\$&')}\\b`, 'gi');
            out = out.replace(re, target);
        }
    }
    return out;
}

// ==========================================================================
// DỊCH TEXT DÀI — chunking cho MyMemory/Libre (Gemini không cần)
// ==========================================================================
async function translateLongText(text, src, tgt) {
    const provider = TRANSLATION_CONFIG.provider;
    // Gemini xử lý tốt đoạn dài, không cần chunk
    if (provider === 'gemini' || provider === 'google') {
        return await translateText(text, src, tgt);
    }

    const MAX_CHUNK = 450;
    if (text.length <= MAX_CHUNK) return await translateText(text, src, tgt);

    const chunks = splitIntoChunks(text, MAX_CHUNK);
    const results = [];
    for (let i = 0; i < chunks.length; i++) {
        showLoading(`Đang dịch... (${i + 1}/${chunks.length})`);
        results.push(await translateText(chunks[i], src, tgt));
        if (i < chunks.length - 1) {
            await new Promise(r => setTimeout(r, 200));
        }
    }
    return results.join(' ');
}

function splitIntoChunks(text, maxLen) {
    const chunks = [];
    const paragraphs = text.split(/\n\n+/);
    let current = '';
    for (const para of paragraphs) {
        if ((current + '\n\n' + para).length <= maxLen) {
            current = current ? current + '\n\n' + para : para;
        } else {
            if (current) chunks.push(current);
            if (para.length > maxLen) {
                const sentences = para.split(/(?<=[.!?。！?])\s+/);
                let sub = '';
                for (const s of sentences) {
                    if ((sub + ' ' + s).length <= maxLen) {
                        sub = sub ? sub + ' ' + s : s;
                    } else {
                        if (sub) chunks.push(sub);
                        if (s.length > maxLen) {
                            for (let i = 0; i < s.length; i += maxLen) {
                                chunks.push(s.substring(i, i + maxLen));
                            }
                            sub = '';
                        } else sub = s;
                    }
                }
                current = sub || '';
            } else current = para;
        }
    }
    if (current) chunks.push(current);
    return chunks;
}

// ==========================================================================
// PII DETECTION
// ==========================================================================
function detectPII(text) {
    if (!PII_CONFIG.enabled || !text) return [];
    const findings = [];
    const seen = new Set();
    for (const [key, p] of Object.entries(PII_CONFIG.patterns)) {
        const regex = new RegExp(p.regex.source, p.regex.flags);
        let m;
        while ((m = regex.exec(text)) !== null) {
            const v = m[0];
            if (p.validate && !p.validate(v)) continue;
            const k = p.label + '|' + v.substring(0, 40);
            if (seen.has(k)) continue;
            seen.add(k);
            findings.push({
                type: key, label: p.label, severity: p.severity,
                value: v.length > 60 ? v.substring(0, 60) + '…' : v
            });
        }
    }
    return findings;
}

function shouldWarnPII(findings) {
    if (findings.length === 0) return false;
    if (PII_CONFIG.mode === 'strict') return true;
    const c = { high: 0, medium: 0, low: 0 };
    findings.forEach(f => c[f.severity]++);
    return c.high >= 1 || c.medium >= 2 || c.low >= 3;
}

let piiResolver = null;
function showPIIWarning(findings) {
    return new Promise((resolve) => {
        piiResolver = resolve;
        const list = document.getElementById('pii-list');
        list.innerHTML = findings.map(f => `
            <div class="pii-item">
                <div class="pii-item-type">${escapeHtml(f.label)}</div>
                <div class="pii-item-value">${escapeHtml(f.value)}</div>
            </div>`).join('');
        document.getElementById('pii-modal').classList.add('show');
    });
}

function hidePIIModal(proceed) {
    document.getElementById('pii-modal').classList.remove('show');
    if (proceed && PII_CONFIG.rememberChoice) piiBypassGranted = true;
    if (piiResolver) piiResolver(!!proceed);
    piiResolver = null;
}

async function checkPIIBeforeTranslate(text) {
    if (piiBypassGranted) return true;
    const findings = detectPII(text);
    if (!shouldWarnPII(findings)) return true;
    return await showPIIWarning(findings);
}

// ==========================================================================
// TEMPLATES UI
// ==========================================================================
function renderTemplates() {
    const container = document.getElementById('template-list');
    if (!container) return;
    container.innerHTML = TEMPLATES.map(t => `
        <div class="template-card" data-id="${t.id}">
            <div class="template-icon">${t.icon}</div>
            <div class="template-body">
                <div class="template-title">${escapeHtml(t.title)}</div>
                <div class="template-preview">${escapeHtml(t.body.substring(0, 90))}…</div>
            </div>
        </div>`).join('');

    container.querySelectorAll('.template-card').forEach(card => {
        card.addEventListener('click', () => {
            const tpl = TEMPLATES.find(t => t.id === card.dataset.id);
            if (!tpl) return;
            const ta = document.getElementById('compose-input');
            if (ta) {
                ta.value = tpl.body;
                document.getElementById('char-count').textContent = ta.value.length;
            }
            // Chuyển sang tab compose
            document.querySelector('.tab-button[data-tab="compose"]').click();
            showToast(`Đã nạp template "${tpl.title}"`, 'success');
        });
    });
}

// ==========================================================================
// HISTORY UI
// ==========================================================================
function renderHistory() {
    const container = document.getElementById('history-list');
    if (!container) return;
    const list = loadHistory();
    if (list.length === 0) {
        container.innerHTML = `<div class="empty-state"><div class="empty-icon">🕐</div><p>Chưa có bản dịch nào</p></div>`;
        return;
    }
    const langLabel = { ja: '🇯🇵', en: '🇬🇧', vi: '🇻🇳' };
    container.innerHTML = list.map(h => {
        const d = new Date(h.timestamp);
        const time = d.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
        return `
        <div class="history-item" data-id="${h.id}">
            <div class="history-meta">
                <span class="history-lang">${langLabel[h.sourceLang] || h.sourceLang} → ${langLabel[h.targetLang] || h.targetLang}</span>
                <span class="history-time">${time}</span>
            </div>
            <div class="history-source">${escapeHtml(h.sourceText.substring(0, 120))}${h.sourceText.length > 120 ? '…' : ''}</div>
            <div class="history-translated">${escapeHtml(h.translatedText.substring(0, 120))}${h.translatedText.length > 120 ? '…' : ''}</div>
            <div class="history-actions">
                <button class="mini-btn" data-act="copy" data-id="${h.id}">📋 Copy</button>
                <button class="mini-btn" data-act="reuse" data-id="${h.id}">♻️ Dùng lại</button>
            </div>
        </div>`;
    }).join('');

    container.querySelectorAll('.mini-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const id = Number(btn.dataset.id);
            const h  = loadHistory().find(x => x.id === id);
            if (!h) return;
            if (btn.dataset.act === 'copy') {
                copyToClipboard(h.translatedText);
            } else {
                const ta = document.getElementById('compose-input');
                if (ta) {
                    ta.value = h.sourceText;
                    document.getElementById('char-count').textContent = ta.value.length;
                }
                document.querySelector('.tab-button[data-tab="compose"]').click();
                showToast('Đã nạp vào ô soạn', 'success');
            }
        });
    });
}

// ==========================================================================
// SETTINGS UI
// ==========================================================================
function openSettings() {
    renderSettings();
    document.getElementById('settings-modal').classList.add('show');
}

function closeSettings() {
    document.getElementById('settings-modal').classList.remove('show');
}

function renderSettings() {
    const provider = TRANSLATION_CONFIG.provider;
    const pSel = document.getElementById('set-provider');
    if (pSel) pSel.value = provider;

    const g = TRANSLATION_CONFIG.providers.gemini;
    const gKey = document.getElementById('set-gemini-key');
    const gMod = document.getElementById('set-gemini-model');
    if (gKey) gKey.value = g.apiKey || '';
    if (gMod) gMod.value = g.model || 'gemini-2.0-flash';

    const goKey = document.getElementById('set-google-key');
    if (goKey) goKey.value = TRANSLATION_CONFIG.providers.google.apiKey || '';
    const lKey = document.getElementById('set-libre-key');
    if (lKey) lKey.value = TRANSLATION_CONFIG.providers.libre.apiKey || '';

    const piiSel = document.getElementById('set-pii-mode');
    if (piiSel) piiSel.value = PII_CONFIG.mode;

    renderGlossaryList();
}

function saveSettings() {
    const v = (id) => (document.getElementById(id) || {}).value || '';

    const provider = v('set-provider') || 'mymemory';
    localStorage.setItem(STORAGE.provider, provider);
    TRANSLATION_CONFIG.provider = provider;

    const gKey = v('set-gemini-key').trim();
    const gMod = v('set-gemini-model').trim() || 'gemini-2.0-flash';
    localStorage.setItem(STORAGE.geminiKey, gKey);
    localStorage.setItem(STORAGE.geminiModel, gMod);
    TRANSLATION_CONFIG.providers.gemini.apiKey = gKey;
    TRANSLATION_CONFIG.providers.gemini.model  = gMod;

    const goKey = v('set-google-key').trim();
    localStorage.setItem(STORAGE.googleKey, goKey);
    TRANSLATION_CONFIG.providers.google.apiKey = goKey;

    const lKey = v('set-libre-key').trim();
    localStorage.setItem(STORAGE.libreKey, lKey);
    TRANSLATION_CONFIG.providers.libre.apiKey = lKey;

    const piiMode = v('set-pii-mode') || 'balanced';
    localStorage.setItem(STORAGE.piiMode, piiMode);
    PII_CONFIG.mode = piiMode;

    // Validate: nếu chọn gemini mà không có key → warn và fallback
    if (provider === 'gemini' && !gKey) {
        showToast('Gemini chưa có API key — sẽ dùng MyMemory tạm thời', 'error');
        TRANSLATION_CONFIG.provider = 'mymemory';
        localStorage.setItem(STORAGE.provider, 'mymemory');
    } else {
        showToast('Đã lưu cài đặt', 'success');
    }
    closeSettings();
}

// ---- Glossary management ----
function renderGlossaryList() {
    const list = document.getElementById('glossary-list');
    if (!list) return;
    const user = loadUserGlossary();
    const entries = Object.entries(user);
    if (entries.length === 0) {
        list.innerHTML = `<div class="glossary-empty">Chưa có thuật ngữ tuỳ chỉnh. (${Object.keys(GLOSSARY_BUILTIN).length} thuật ngữ HR mặc định đang hoạt động)</div>`;
        return;
    }
    list.innerHTML = entries.map(([src, tgt]) => `
        <div class="glossary-item">
            <span class="glossary-src">${escapeHtml(src)}</span>
            <span class="glossary-arrow">→</span>
            <span class="glossary-tgt">${escapeHtml(tgt)}</span>
            <button class="mini-btn" data-src="${escapeHtml(src)}">🗑</button>
        </div>`).join('');
    list.querySelectorAll('.mini-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const src = btn.dataset.src;
            const u = loadUserGlossary();
            delete u[src];
            saveUserGlossary(u);
            renderGlossaryList();
        });
    });
}

function addGlossaryTerm() {
    const src = (document.getElementById('glossary-src') || {}).value.trim();
    const tgt = (document.getElementById('glossary-tgt') || {}).value.trim();
    if (!src || !tgt) {
        showToast('Nhập cả thuật ngữ gốc và bản dịch', 'error');
        return;
    }
    const u = loadUserGlossary();
    u[src] = tgt;
    saveUserGlossary(u);
    document.getElementById('glossary-src').value = '';
    document.getElementById('glossary-tgt').value = '';
    renderGlossaryList();
    showToast('Đã thêm thuật ngữ', 'success');
}

// ==========================================================================
// UI HELPERS
// ==========================================================================
function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
}

function escapeHtml(str) {
    const d = document.createElement('div');
    d.textContent = str == null ? '' : String(str);
    return d.innerHTML;
}

function showLoading(text = 'Đang xử lý...') {
    const t = document.getElementById('loading-text');
    const o = document.getElementById('loading-overlay');
    if (t) t.textContent = text;
    if (o) o.classList.add('show');
}

function hideLoading() {
    const o = document.getElementById('loading-overlay');
    if (o) o.classList.remove('show');
}

function showToast(message, type = '') {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = message;
    t.className = 'toast show ' + type;
    setTimeout(() => t.classList.remove('show'), 2800);
}

function copyToClipboard(text) {
    if (!text || !text.trim()) return showToast('Không có nội dung để copy', 'error');
    if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(
            () => showToast('Đã copy vào clipboard', 'success'),
            () => fallbackCopy(text)
        );
    } else fallbackCopy(text);
}

function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
        document.execCommand('copy');
        showToast('Đã copy vào clipboard', 'success');
    } catch {
        showToast('Không copy được', 'error');
    }
    document.body.removeChild(ta);
}
