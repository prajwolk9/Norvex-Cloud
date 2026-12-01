import test from 'node:test';
import assert from 'node:assert/strict';
import {displayContent,systemText,statusLabel,skillLabel,feedbackText} from '../lib/presentation';
import {sampleAssessments} from '../lib/server/seeds';

test('sample content renders one language without changing submitted values',()=>{
 const before=JSON.stringify(sampleAssessments);
 for(const a of sampleAssessments){
  const values=[a.title,a.description,...a.materials.flatMap(m=>[m.title,m.body]),...a.questions.flatMap(q=>[q.prompt,...(q.options??[])])];
  for(const value of values){
   assert.doesNotMatch(displayContent(value,'en'),/[\u3400-\u9fff]/,value);
   assert.match(displayContent(value,'zh'),/[\u3400-\u9fff]/,value);
  }
 }
 assert.equal(JSON.stringify(sampleAssessments),before);
 const raw=sampleAssessments[0].questions[0].options![0];
 assert.equal(displayContent(raw,'en'),'Red apple');assert.equal(displayContent(raw,'zh'),'红苹果');
 assert.equal(raw,sampleAssessments[0].questions[0].answerKey);
});
test('auth errors, review status and legacy notifications localize without losing project names',()=>{
 assert.equal(systemText('Invalid email or password.','zh'),'邮箱或密码不正确。');
 assert.equal(systemText('Sign in to continue. / 请先登录。','en'),'Sign in to continue.');
 assert.equal(statusLabel('needs_improvement','zh'),'待提升');
 assert.equal(statusLabel('admin','en'),'Super Administrator');
 assert.equal(skillLabel('text-classification','zh'),'文本分类');
 assert.equal(systemText('Project invitation / 项目邀请: Alpha / Beta','en'),'Project invitation: Alpha / Beta');
 const graded=sampleAssessments[0].title+': Passed / 已通过. Automatic scoring / 客观题自动评分';
 assert.doesNotMatch(systemText(graded,'en'),/[\u3400-\u9fff]/);
 assert.equal(systemText(graded,'zh'),'基础能力示例: 已通过. 客观题自动评分');
 assert.equal(systemText('Please check availability. / 请检查availability。','zh'),'请检查可参与时间。');
});
test('participant and administrator authored text is preserved',()=>{
 const raw='My answer / 我的答案: A/B <text>';assert.equal(displayContent(raw,'en'),raw);assert.equal(displayContent(raw,'zh'),raw);
 assert.equal(displayContent('Client task 3','zh'),'Client task 3');
 assert.equal(systemText('Please review my feedback in English.','zh'),'Please review my feedback in English.');
 assert.equal(feedbackText('Red apple','zh'),'Red apple');
 assert.equal(feedbackText('我的反馈 / My feedback','en'),'我的反馈 / My feedback');
});
test('learning, material-state, project-state and personnel-filter errors localize',()=>{
 assert.equal(systemText('Invalid talent filters.','zh'),'人才筛选条件无效。');
 assert.equal(systemText('Invalid talent filters.','en'),'Invalid talent filters.');
 assert.equal(systemText('Invalid published value.','zh'),'发布状态值无效。');
 assert.equal(systemText('Invalid project status.','zh'),'项目状态无效。');
 assert.equal(systemText('This assessment is not assigned to you.','zh'),'该测评未分配给你。');
 assert.equal(systemText('This assessment is not assigned to you.','en'),'This assessment is not assigned to you.');
 assert.equal(systemText('This assessment has no learning materials.','zh'),'该测评没有学习材料。');
 assert.equal(systemText('Invalid version.','zh'),'版本号无效，请刷新后重试。');
 assert.equal(systemText('Project not found.','zh'),'项目不存在。');
 assert.equal(systemText('Please check version.','zh'),'请检查版本。');
});
test('version 409 dual-string error resolves in both languages',()=>{
 const server='Assessment version mismatch. Reload the materials. / 内容已更新，请重新加载。';
 assert.equal(systemText(server,'zh'),'内容已更新，请重新加载。');
 assert.equal(systemText(server,'en'),'Assessment version mismatch. Reload the materials.');
 assert.equal(systemText('Assessment version mismatch. Reload the materials.','zh'),'内容已更新，请重新加载。');
});
test('language switching keeps user content and custom titles with slashes intact',()=>{
 const skill='Escalation handling L1/L2';assert.equal(skillLabel(skill,'zh'),skill);assert.equal(skillLabel(skill,'en'),skill);
 assert.equal(skillLabel('music_theory','zh'),'乐理与识谱');
 assert.equal(skillLabel('music_theory','en'),'Music theory & reading scores');
 assert.equal(skillLabel('speech_transcription','zh'),'语音转写');
 assert.equal(skillLabel('music-annotation','zh'),'音乐标注');
 assert.equal(skillLabel('music-annotation','en'),'Music annotation');
 const title='Q3/Retainer review';assert.equal(displayContent(title,'zh'),title);assert.equal(systemText(title,'en'),title);
 const manual='Great attention to detail / 建议加强细节';assert.equal(feedbackText(manual,'zh'),manual);assert.equal(feedbackText(manual,'en'),manual);
 const dual='Invalid role. / 请选择有效的角色。';
 assert.equal(systemText(dual,'en'),'Invalid role.');assert.equal(systemText(dual,'zh'),'请选择有效的角色。');
});
test('recruitment and operations messages switch language without changing authored text',()=>{
 assert.equal(systemText('Opportunity not found.','zh'),'招募机会不存在。');
 assert.equal(systemText('This opportunity is not open.','zh'),'该招募机会当前未开放。');
 assert.equal(systemText('Position created.','zh'),'职位已创建。');
 assert.equal(systemText('职位已创建。','en'),'Position created.');
 assert.equal(systemText('Please check requirements.','zh'),'请检查任职要求。');
 assert.equal(systemText('Please check compensation.','zh'),'请检查报酬说明。');
 assert.equal(systemText('测评已下架；已有草稿与结果保持不变。','en'),'Assessment withdrawn; existing drafts and results are kept.');
 assert.equal(systemText('已记录阅读确认。这不构成分数，也不构成资格。','en'),'Reading acknowledgment recorded. It is not a score or a qualification.');
 assert.equal(feedbackText('Position created. / 建议练习更多','zh'),'Position created. / 建议练习更多');
});
