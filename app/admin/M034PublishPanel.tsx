"use client";

import { useState } from 'react';
import { api } from '@/lib/client';
import type { Project } from '@/lib/types';
import type { M034QuestionSpec } from '@/lib/m034/protocol';
import { displayContent, skillLabel, systemText } from '@/lib/presentation';
import { useSiteLanguage } from '../useSiteLanguage';
import M034TrainingFrame from '../components/M034TrainingFrame';


type Preview = { previewHash: string; spec: M034QuestionSpec; summary: string; summaryEn: string };

export default function M034PublishPanel({ projects, disabled, onPublished, onOpenProjects }: {
  projects: Project[];
  disabled: boolean;
  onPublished: () => Promise<void>;
  onOpenProjects?: () => void;
}) {
  const { language } = useSiteLanguage('en');
  const zh = language === 'zh';
  const t = (en: string, cn: string) => (zh ? cn : en);

  const [source, setSource] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('M034 模拟测试');
  const [description, setDescription] = useState('按原始预标注听辨并校对歌曲。核对结构切分与分段标注后提交。');
  const [reviewNote, setReviewNote] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const busy = disabled || working;
  const openProjects = projects.filter(project => project.status === 'open');

  function setContent(text: string) {
    setSource(text);
    setPreview(null);
    setConfirmed(false);
    setNotice('');
  }

  async function validate() {
    setError('');
    setWorking(true);
    setPreview(null);
    setConfirmed(false);
    try {
      const definition: unknown = JSON.parse(source);
      setPreview(await api<Preview>('/admin/m034/preview', { definition, language }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setWorking(false);
    }
  }

  async function publish() {
    if (!preview || !confirmed || !projectId || busy) return;
    setError('');
    setWorking(true);
    try {
      await api('/admin/m034/publish', {
        definition: JSON.parse(source),
        previewHash: preview.previewHash,
        projectId,
        title,
        description,
        reviewNote,
        maxAttempts: 1,
        language,
      });
      setNotice(
        t(
          'M034 project simulation training item has been created and linked to the selected project. Existing invitations and attempts keep their prior version; no participants were invited.',
          'M034 项目模拟培训题已由服务器创建并关联到所选项目。已有邀请和旧答卷保持原题版本；本次没有向任何人员发送邀请。',
        ),
      );
      setPreview(null);
      setConfirmed(false);
      await onPublished();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setWorking(false);
    }
  }

  return (
    <section className="nc-card" aria-label={t('M034 project simulation training publish', 'M034 项目模拟培训发布')}>
      <h2>{t('M034 project simulation training item', 'M034 项目模拟培训题')}</h2>
      <p>
        {t(
          'Import JSON → server validation → candidate preview → review & publish to an open project. Submissions enter the Project Simulation Training review queue.',
          '导入题目 → 服务端校验 → 候选人预览 → 审核并发布到开放中项目。所有答案由平台账号关联，提交后进入「项目模拟培训」评审队列。',
        )}
      </p>
      {openProjects.length === 0 && (
        <div className="rbp-status-line rbp-status-line--warn" role="status">
          <span>
            {t(
              'No open projects are available yet. Create or reopen a project in Project Board before publishing M034 training.',
              '当前暂无开放中的项目，发布 M034 模拟培训前需先在「项目广场」创建或重新开放项目。',
            )}
          </span>
          {onOpenProjects && (
            <div className="rbp-row">
              <button type="button" className="rbp-btn rbp-btn-sm" disabled={busy} onClick={onOpenProjects}>
                {t('Open Project Board', '前往项目广场创建项目')}
              </button>
            </div>
          )}
        </div>
      )}
      <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <div className="nc-row">
          <label>
            {t('Import single-item JSON', '导入单题JSON')}
            <input
              type="file"
              accept=".json,application/json"
              onChange={async event => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                if (file.size > 131072) {
                  setError(t('Single-item JSON must be 128 KiB or smaller.', '单题JSON不能超过128KiB。'));
                  return;
                }
                setContent(await file.text());
              }}
            />
          </label>
        </div>
        <label>
          {t('Internal question JSON', '题目内部格式JSON')}
          <textarea
            aria-label={t('M034 question JSON', 'M034题目JSON')}
            value={source}
            onChange={event => setContent(event.target.value)}
          />
        </label>
        <div className="rbp-row">
          <button type="button" className="rbp-btn" disabled={!source.trim()} onClick={() => void validate()}>
            {t('Validate & preview', '校验并预览')}
          </button>
        </div>
        <p className="nc-hint">
          {t(
            'Use the platform question JSON for the registered training recording. Listen to the recording and check the starter annotations before publishing.',
            '请导入已登记实训录音的平台题目 JSON，并在发布前试听、核对预标注。',
          )}
        </p>
        {preview && (
          <>
            <div className="rbp-status-line rbp-status-line--ok" role="status">{zh ? preview.summary : preview.summaryEn}</div>
            <p className="nc-hint">
              {t(
                'Candidate perspective preview: test audio playback and controls below. Preview inputs are never saved or submitted.',
                '候选人视角预览：可试听和尝试操作；预览中的答案不会保存或提交。',
              )}
            </p>
            <M034TrainingFrame key={preview.previewHash} spec={preview.spec} attemptId="m034-admin-preview" value="" readOnly={false} />
            <label>
              {t('Target open project', '所属项目')}
              <select
                required
                value={projectId}
                onChange={event => {
                  setProjectId(event.target.value);
                  setConfirmed(false);
                }}
              >
                <option value="">{t('Select an open project', '选择已有项目')}</option>
                {openProjects.map(project => (
                  <option key={project.id} value={project.id}>
                    {displayContent(project.title, language)} · {skillLabel(project.skill, language)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('Training title', '实训标题')}
              <input
                required
                maxLength={180}
                value={title}
                onChange={event => {
                  setTitle(event.target.value);
                  setConfirmed(false);
                }}
              />
            </label>
            <label>
              {t('Training description', '实训说明')}
              <textarea
                required
                maxLength={3000}
                value={description}
                onChange={event => {
                  setDescription(event.target.value);
                  setConfirmed(false);
                }}
              />
            </label>
            <label>
              {t('Review note (required)', '审核意见（必填）')}
              <textarea
                required
                maxLength={3000}
                value={reviewNote}
                onChange={event => setReviewNote(event.target.value)}
              />
            </label>
            <label className="rbp-check">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={event => setConfirmed(event.target.checked)}
              />
              <span>
                {t(
                  'I have verified the question, synthetic demo attribute, and target project, and approve publishing as a project training item without inviting participants.',
                  '我已核对上述题目、演示属性和目标项目，批准以项目实训发布。本次不邀请员工。',
                )}
              </span>
            </label>
            <div className="rbp-row">
              <button
                type="button"
                className="rbp-btn rbp-btn-primary"
                disabled={!confirmed || !projectId || !title.trim() || !description.trim() || !reviewNote.trim()}
                onClick={() => void publish()}
              >
                {t('Review & publish project training', '审核并发布项目实训题')}
              </button>
            </div>
          </>
        )}
      </fieldset>
      {error && (
        <div className="rbp-status-line rbp-status-line--danger" role="alert" style={{ whiteSpace: 'pre-wrap' }}>
          {systemText(error, language)}
        </div>
      )}
      {notice && (
        <div className="rbp-status-line rbp-status-line--ok" role="status">
          {notice}
        </div>
      )}
    </section>
  );
}
