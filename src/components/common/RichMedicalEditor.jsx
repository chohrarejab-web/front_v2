import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import Placeholder from '@tiptap/extension-placeholder';
import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table';
import {
  Undo2,
  Redo2,
  Bold,
  Italic,
  Underline as UnderlineIcon,
  List,
  ListOrdered,
  Table as TableIcon,
  Trash2,
  Maximize2,
  Minimize2,
  FileText,
  ChevronDown,
  Mic,
  MicOff,
  Square,
  Heading2,
  Heading3,
  Pilcrow,
  AlignLeft,
  AlignRight
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useVoiceDictation } from '../../hooks/useVoiceDictation';
import { isHtmlContent } from '../../utils/clinicalHtml';

const MEDICAL_SYMBOLS = [
  '°C', 'mmHg', 'g/L', 'mg/dL', 'µmol/L', 'bpm', 'SpO₂',
  '±', '≤', '≥', '↑', '↓', '→', '♀', '♂'
];

const CLINICAL_TEMPLATES_FR = [
  {
    id: 'bilan-normal',
    label: 'Bilan Biologique Normal',
    html: `<h3>Bilan Biologique &amp; Examen Clinique</h3><ul><li><strong>Glycémie à jeun :</strong> 0.95 g/L (Normale)</li><li><strong>Tension artérielle :</strong> 120/80 mmHg — Auscultation cardio-pulmonaire normale.</li><li><strong>Conclusion :</strong> Absence d'anomalie aiguë. Contrôle de routine recommandé.</li></ul>`
  },
  {
    id: 'suivi-hta',
    label: 'Suivi HTA / Cardiologie',
    html: `<h3>Suivi Cardiovasculaire &amp; HTA</h3><table><tbody><tr><th>Paramètre</th><th>Résultat</th></tr><tr><td>Tension Artérielle</td><td>135/85 mmHg</td></tr><tr><td>Fréquence Cardiaque</td><td>72 bpm</td></tr><tr><td>ECG</td><td>Rythme sinusal régulier</td></tr></tbody></table><p><strong>Conduite à tenir :</strong> Poursuite du traitement actuel et contrôle tensionnel dans 1 mois.</p>`
  },
  {
    id: 'compte-rendu',
    label: 'Compte-Rendu Examen',
    html: `<h3>Examen Clinique</h3><p>Patient en bon état général, apyrétique (37.0 °C), SpO₂ 99%.</p><h3>Conclusion &amp; Recommandations</h3><ul><li>Examen clinique sans particularité.</li><li>Réévaluation clinique si persistance des symptômes.</li></ul>`
  },
  {
    id: 'synthese-confrere',
    label: 'Synthèse Confraternelle',
    html: `<h3>Motif de Consultation &amp; Antécédents</h3><p>Cher Confrère, je vous adresse ce patient pour avis spécialisé et prise en charge complémentaire.</p><ul><li><strong>Éléments cliniques :</strong> ...</li><li><strong>Traitement en cours :</strong> ...</li></ul>`
  }
];

const CLINICAL_TEMPLATES_AR = [
  {
    id: 'bilan-normal',
    label: 'فحص بيولوجي عادي',
    html: `<h3>نتائج التحاليل والفحص السريري</h3><ul><li><strong>نسبة السكر صائم :</strong> 0.95 g/L (طبيعي)</li><li><strong>ضغط الدم :</strong> 120/80 mmHg — فحص القلب والرئتين سليم.</li><li><strong>الاستنتاج :</strong> لا توجد مؤشرات مرضية حادة، يُنصح بالمتابعة الدورية.</li></ul>`
  },
  {
    id: 'suivi-hta',
    label: 'متابعة ضغط الدم والقلب',
    html: `<h3>متابعة أمراض القلب وضغط الدم</h3><table><tbody><tr><th>المؤشر</th><th>النتيجة</th></tr><tr><td>ضغط الدم</td><td>135/85 mmHg</td></tr><tr><td>نبض القلب</td><td>72 bpm</td></tr><tr><td>تخطيط القلب ECG</td><td>إيقاع جيبي منتظم</td></tr></tbody></table><p><strong>التوصية :</strong> مواصلة العلاج الحالي مع مراقبة الضغط بعد شهر.</p>`
  },
  {
    id: 'compte-rendu',
    label: 'تقرير فحص سريري',
    html: `<h3>الفحص السريري</h3><p>حالة عامة جيدة، حرارة طبيعية (37.0 °C)، نسبة الأكسجين SpO₂ 99%.</p><h3>الاستنتاج والتوصيات</h3><ul><li>فحص سريري طبيعي ومستقر.</li><li>إعادة التقييم في حال استمرار الأعراض.</li></ul>`
  }
];

function normalizeInitialHtml(val) {
  if (!val || typeof val !== 'string') return '';
  if (isHtmlContent(val)) return val;
  // Convert plain text lines into clean <p> blocks
  return val
    .split(/\n+/)
    .map((line) => `<p>${line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`)
    .join('');
}

/**
 * Option 1 — Éditeur Clinique Pro (Tiptap + Style Overleaf)
 * Rich-text clinical document editor with medical symbols, 1-click templates,
 * lab summary tables, FR/AR live voice dictation, and fullscreen writing mode.
 */
export default function RichMedicalEditor({
  value = '',
  onChange,
  placeholder = '',
  minHeight = '140px',
  label = ''
}) {
  const { lang } = useLanguage();
  const isAr = lang === 'ar';

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showSymbolsMenu, setShowSymbolsMenu] = useState(false);
  const [showTemplatesMenu, setShowTemplatesMenu] = useState(false);
  const [showHeadingMenu, setShowHeadingMenu] = useState(false);
  const [voiceBuffer, setVoiceBuffer] = useState('');

  const toolbarRef = useRef(null);
  const lastEmittedHtmlRef = useRef(value || '');
  const voiceBaseHtmlRef = useRef('');

  const templates = isAr ? CLINICAL_TEMPLATES_AR : CLINICAL_TEMPLATES_FR;

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        underline: false
      }),
      Underline,
      TextAlign.configure({
        types: ['heading', 'paragraph']
      }),
      Placeholder.configure({
        placeholder: placeholder || (isAr ? 'اكتب الاستنتاجات والنتائج السريرية هنا...' : 'Saisissez vos conclusions cliniques, observations ou utilisez la dictée vocale...')
      }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell
    ],
    content: normalizeInitialHtml(value),
    onUpdate: ({ editor: ed }) => {
      const html = ed.isEmpty ? '' : ed.getHTML();
      lastEmittedHtmlRef.current = html;
      if (typeof onChange === 'function') {
        onChange(html);
      }
    }
  });

  // Keep editor synced if parent resets value (e.g. clearing form or switching template)
  useEffect(() => {
    if (!editor) return;
    if ((value || '') !== (lastEmittedHtmlRef.current || '')) {
      lastEmittedHtmlRef.current = value || '';
      editor.commands.setContent(normalizeInitialHtml(value), { emitUpdate: false });
    }
  }, [value, editor]);

  // Close popovers on outside click
  useEffect(() => {
    const onDocClick = (e) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target)) {
        setShowSymbolsMenu(false);
        setShowTemplatesMenu(false);
        setShowHeadingMenu(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Close fullscreen on Escape
  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  // Live voice dictation wired directly into the Tiptap editor
  const {
    isSupported: voiceSupported,
    isListening,
    error: voiceError,
    dictationLang,
    toggle: rawToggleVoice,
    switchLang
  } = useVoiceDictation({
    value: voiceBuffer,
    onChange: (spokenText) => {
      setVoiceBuffer(spokenText);
      if (!editor) return;
      const safeSpoken = String(spokenText || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      const base = voiceBaseHtmlRef.current;
      const nextHtml = base
        ? `${base}<p>${safeSpoken}</p>`
        : `<p>${safeSpoken}</p>`;
      lastEmittedHtmlRef.current = nextHtml;
      editor.commands.setContent(nextHtml, { emitUpdate: false });
      if (typeof onChange === 'function') {
        onChange(nextHtml);
      }
    },
    defaultLang: isAr ? 'ar-TN' : 'fr-FR'
  });

  const handleToggleVoice = () => {
    if (!isListening && editor) {
      voiceBaseHtmlRef.current = editor.isEmpty ? '' : editor.getHTML();
      setVoiceBuffer('');
    }
    rawToggleVoice();
  };

  const wordCount = useMemo(() => {
    if (!editor) return 0;
    const txt = editor.getText().trim();
    if (!txt) return 0;
    return txt.split(/\s+/).filter(Boolean).length;
  }, [editor, value]);

  const insertSymbol = (sym) => {
    if (!editor) return;
    editor.chain().focus().insertContent(`${sym} `).run();
    setShowSymbolsMenu(false);
  };

  const insertTemplate = (tplHtml) => {
    if (!editor) return;
    if (editor.isEmpty) {
      editor.chain().focus().setContent(tplHtml).run();
    } else {
      editor.chain().focus().insertContent(tplHtml).run();
    }
    setShowTemplatesMenu(false);
  };

  const insertLabTable = () => {
    if (!editor) return;
    const headerParam = isAr ? 'المؤشر' : 'Paramètre';
    const headerRes = isAr ? 'النتيجة' : 'Résultat';
    editor
      .chain()
      .focus()
      .insertContent(
        `<table><tbody><tr><th>${headerParam}</th><th>${headerRes}</th></tr><tr><td></td><td></td></tr><tr><td></td><td></td></tr></tbody></table><p></p>`
      )
      .run();
  };

  const isDictatingAr = dictationLang.startsWith('ar');

  const voiceErrorText = (() => {
    if (!voiceError) return '';
    if (voiceError === 'permission-denied') {
      return isAr ? 'يرجى السماح بالميكروفون في المتصفح.' : 'Autorisez le microphone dans le navigateur.';
    }
    if (voiceError === 'no-microphone') {
      return isAr ? 'لم يتم العثور على ميكروفون.' : 'Aucun microphone détecté sur ce PC.';
    }
    if (voiceError === 'network') {
      return isAr ? 'الخدمة الصوتية محجوبة (استخدم Chrome أو Edge).' : 'Dictée bloquée par ce navigateur (utilisez Chrome ou Edge).';
    }
    return isAr ? 'تعذر تشغيل الإملاء الصوتي.' : 'Impossible de démarrer la dictée vocale.';
  })();

  const btnCls = (active) =>
    `p-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center justify-center ${
      active
        ? 'bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 shadow-2xs'
        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 hover:text-slate-900 dark:hover:text-white'
    }`;

  const editorBody = (
    <div
      className={`rich-medical-editor-shell flex flex-col bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 rounded-2xl overflow-visible shadow-xs focus-within:border-[#00A896] focus-within:ring-2 focus-within:ring-[#00A896]/20 transition-all ${
        isFullscreen ? 'w-full max-w-4xl h-[86vh] shadow-2xl border-teal-500/40' : ''
      }`}
    >
      {/* Fullscreen header */}
      {isFullscreen && (
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/90 rounded-t-2xl">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#00A896]" />
            <span className="text-sm font-black text-slate-900 dark:text-white">
              {label || (isAr ? 'محرر التقرير الطبي' : 'Éditeur Clinique Pro — Maw3idi')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setIsFullscreen(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-teal-600 hover:text-white text-xs font-bold transition-colors cursor-pointer"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            <span>{isAr ? 'تصغير' : 'Fermer plein écran'}</span>
          </button>
        </div>
      )}

      {/* Overleaf-inspired Top Toolbar */}
      <div
        ref={toolbarRef}
        className={`flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-2 bg-slate-50/90 dark:bg-slate-900/90 border-b border-slate-200/80 dark:border-slate-800 ${
          isFullscreen ? '' : 'rounded-t-2xl'
        }`}
      >
        {/* Left formatting controls */}
        <div className="flex flex-wrap items-center gap-0.5">
          {/* Undo / Redo */}
          <button
            type="button"
            onClick={() => editor?.chain().focus().undo().run()}
            disabled={!editor?.can().undo()}
            title={isAr ? 'تراجع (Ctrl+Z)' : 'Annuler (Ctrl+Z)'}
            className={`${btnCls(false)} disabled:opacity-35 disabled:cursor-not-allowed`}
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().redo().run()}
            disabled={!editor?.can().redo()}
            title={isAr ? 'إعادة (Ctrl+Y)' : 'Rétablir (Ctrl+Y)'}
            className={`${btnCls(false)} disabled:opacity-35 disabled:cursor-not-allowed`}
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          <span className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-1" />

          {/* Heading Dropdown (TT) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowHeadingMenu((v) => !v);
                setShowSymbolsMenu(false);
                setShowTemplatesMenu(false);
              }}
              title={isAr ? 'العنوان / حجم الخط' : 'Style de texte & Titres'}
              className={`${btnCls(editor?.isActive('heading'))} gap-0.5 px-2`}
            >
              <span className="font-serif font-black text-xs">TT</span>
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>
            {showHeadingMenu && (
              <div className="absolute left-0 top-full mt-1.5 z-50 w-44 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1 space-y-0.5">
                <button
                  type="button"
                  onClick={() => { editor?.chain().focus().setParagraph().run(); setShowHeadingMenu(false); }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-teal-950/50 cursor-pointer"
                >
                  <Pilcrow className="w-3.5 h-3.5 text-slate-400" />
                  <span>{isAr ? 'نص عادي' : 'Texte normal'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => { editor?.chain().focus().toggleHeading({ level: 2 }).run(); setShowHeadingMenu(false); }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-sm font-black text-slate-900 dark:text-white hover:bg-teal-50 dark:hover:bg-teal-950/50 cursor-pointer"
                >
                  <Heading2 className="w-3.5 h-3.5 text-teal-600" />
                  <span>{isAr ? 'عنوان رئيسي' : 'Titre de section'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => { editor?.chain().focus().toggleHeading({ level: 3 }).run(); setShowHeadingMenu(false); }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-extrabold text-slate-800 dark:text-slate-100 hover:bg-teal-50 dark:hover:bg-teal-950/50 cursor-pointer"
                >
                  <Heading3 className="w-3.5 h-3.5 text-teal-600" />
                  <span>{isAr ? 'عنوان فرعي' : 'Sous-titre'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Bold / Italic / Underline */}
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleBold().run()}
            title={isAr ? 'عريض (Ctrl+B)' : 'Gras (Ctrl+B)'}
            className={btnCls(editor?.isActive('bold'))}
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleItalic().run()}
            title={isAr ? 'مائل (Ctrl+I)' : 'Italique (Ctrl+I)'}
            className={btnCls(editor?.isActive('italic'))}
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleUnderline().run()}
            title={isAr ? 'تسطير (Ctrl+U)' : 'Souligné (Ctrl+U)'}
            className={btnCls(editor?.isActive('underline'))}
          >
            <UnderlineIcon className="w-3.5 h-3.5" />
          </button>

          <span className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-1" />

          {/* Bullet & Ordered Lists */}
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
            title={isAr ? 'قائمة نقطية' : 'Liste à puces'}
            className={btnCls(editor?.isActive('bulletList'))}
          >
            <List className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleOrderedList().run()}
            title={isAr ? 'قائمة مرقمة' : 'Liste numérotée'}
            className={btnCls(editor?.isActive('orderedList'))}
          >
            <ListOrdered className="w-3.5 h-3.5" />
          </button>

          {/* Align Left / Right (handy for FR/AR mix) */}
          <button
            type="button"
            onClick={() => editor?.chain().focus().setTextAlign('left').run()}
            title={isAr ? 'محاذاة لليسار' : 'Aligner à gauche'}
            className={btnCls(editor?.isActive({ textAlign: 'left' }))}
          >
            <AlignLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().setTextAlign('right').run()}
            title={isAr ? 'محاذاة لليمين' : 'Aligner à droite (AR)'}
            className={btnCls(editor?.isActive({ textAlign: 'right' }))}
          >
            <AlignRight className="w-3.5 h-3.5" />
          </button>

          <span className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-1" />

          {/* Insert Lab Table / Delete Table */}
          <button
            type="button"
            onClick={insertLabTable}
            title={isAr ? 'إدراج جدول تحاليل' : 'Insérer un tableau de bilan'}
            className={btnCls(editor?.isActive('table'))}
          >
            <TableIcon className="w-3.5 h-3.5" />
          </button>
          {editor?.isActive('table') && (
            <button
              type="button"
              onClick={() => editor?.chain().focus().deleteTable().run()}
              title={isAr ? 'حذف الجدول' : 'Supprimer le tableau'}
              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Medical Symbols Ω Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowSymbolsMenu((v) => !v);
                setShowTemplatesMenu(false);
                setShowHeadingMenu(false);
              }}
              title={isAr ? 'رموز ووحدات طبية' : 'Symboles & unités médicales'}
              className={`${btnCls(showSymbolsMenu)} px-2 font-serif text-sm`}
            >
              Ω
            </button>
            {showSymbolsMenu && (
              <div className="absolute left-0 top-full mt-1.5 z-50 w-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-2">
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5 px-1">
                  {isAr ? 'رموز طبية سريعة' : 'Symboles médicaux'}
                </p>
                <div className="flex flex-wrap gap-1">
                  {MEDICAL_SYMBOLS.map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => insertSymbol(sym)}
                      className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/60 hover:text-teal-700 dark:hover:text-teal-300 border border-slate-200/80 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                    >
                      {sym}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right controls: Templates + Voice Dictation + Fullscreen */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* 1-Click Clinical Templates Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowTemplatesMenu((v) => !v);
                setShowSymbolsMenu(false);
                setShowHeadingMenu(false);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-400 hover:text-teal-700 dark:hover:text-teal-300 transition-colors cursor-pointer"
            >
              <FileText className="w-3 h-3 text-teal-600" />
              <span>{isAr ? 'نماذج' : 'Modèles'}</span>
              <ChevronDown className="w-3 h-3 opacity-60" />
            </button>
            {showTemplatesMenu && (
              <div className="absolute right-0 top-full mt-1.5 z-50 w-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1.5 space-y-0.5">
                {templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => insertTemplate(tpl.html)}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-teal-950/50 hover:text-teal-700 dark:hover:text-teal-300 transition-colors cursor-pointer"
                  >
                    + {tpl.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* FR / AR Speech Lang Switch */}
          {voiceSupported && (
            <button
              type="button"
              onClick={() => switchLang(isDictatingAr ? 'fr-FR' : 'ar-TN')}
              title={isAr ? 'تغيير لغة الإملاء الصوتي' : 'Langue de dictée vocale (FR / AR)'}
              className="px-2 py-1 rounded-lg text-[10px] font-black border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-teal-400 hover:text-teal-700 cursor-pointer"
            >
              {isDictatingAr ? 'AR' : 'FR'}
            </button>
          )}

          {/* Voice Dictation Mic Button */}
          <button
            type="button"
            onClick={handleToggleVoice}
            disabled={!voiceSupported}
            title={
              !voiceSupported
                ? (isAr ? 'استخدم Chrome أو Edge للإملاء الصوتي' : 'Utilisez Chrome ou Edge pour la dictée vocale')
                : isListening
                  ? (isAr ? 'إيقاف الإملاء' : 'Arrêter la dictée')
                  : (isAr ? 'الكتابة بالصوت' : 'Dicter par la voix')
            }
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all cursor-pointer select-none ${
              !voiceSupported
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700 cursor-not-allowed'
                : isListening
                  ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-md shadow-rose-500/30 ring-2 ring-rose-300/60 animate-pulse'
                  : 'bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 dark:hover:bg-teal-900/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800'
            }`}
          >
            {!voiceSupported ? (
              <MicOff className="w-3.5 h-3.5" />
            ) : isListening ? (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                <Square className="w-2.5 h-2.5 fill-current" />
                <span>{isAr ? 'إيقاف...' : 'Écoute...'}</span>
              </>
            ) : (
              <>
                <Mic className="w-3.5 h-3.5" />
                <span>{isAr ? 'إملاء' : 'Dicter'}</span>
              </>
            )}
          </button>

          {/* Fullscreen Expand Button */}
          {!isFullscreen && (
            <button
              type="button"
              onClick={() => setIsFullscreen(true)}
              title={isAr ? 'ملء الشاشة' : 'Agrandir en plein écran'}
              className={btnCls(false)}
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Document Canvas */}
      <div
        className={`rich-medical-editor-content px-3.5 py-3 text-xs sm:text-[13px] text-slate-800 dark:text-slate-100 overflow-y-auto ${
          isFullscreen ? 'flex-1 px-8 py-6 text-sm' : ''
        }`}
        style={isFullscreen ? undefined : { minHeight, maxHeight: '340px' }}
        onClick={() => editor?.commands.focus()}
      >
        <EditorContent editor={editor} />
      </div>

      {/* Bottom Status Bar */}
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-slate-50/70 dark:bg-slate-900/60 border-t border-slate-100 dark:border-slate-800 rounded-b-2xl text-[10px] font-semibold text-slate-400">
        <div className="flex items-center gap-2">
          <span>
            {wordCount} {isAr ? 'كلمة' : wordCount > 1 ? 'mots' : 'mot'}
          </span>
          {isListening && (
            <span className="text-rose-600 dark:text-rose-400 font-bold flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
              {isAr ? 'جاري الاستماع...' : 'Dictée vocale active...'}
            </span>
          )}
          {voiceErrorText && (
            <span className="text-rose-600 dark:text-rose-400 font-bold">{voiceErrorText}</span>
          )}
        </div>
        <span className="text-teal-600/80 dark:text-teal-400/80 font-bold">
          {isAr ? 'محرر طبي متقدم' : 'Éditeur Clinique Pro'}
        </span>
      </div>
    </div>
  );

  if (isFullscreen && typeof document !== 'undefined') {
    return createPortal(
      <div
        className="fixed inset-0 z-[99999] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
        onClick={(e) => {
          if (e.target === e.currentTarget) setIsFullscreen(false);
        }}
      >
        {editorBody}
      </div>,
      document.body
    );
  }

  return editorBody;
}
