// Review-only adapter: preserve BeatHamster v7 field/structure/audio/dictionary behavior;
// route answers to the parent platform instead of localStorage or the offline review queue.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'lib/m034/runtime/v6');
const runtime = join(root, 'lib/m034/runtime');
mkdirSync(runtime, { recursive: true });
const read = name => readFileSync(join(source, name), 'utf8');
const student = read('m034-student.js');
assert.ok(student.includes('options.platformMode'), 'Expected native platformMode support in m034-student.js');
assert.equal(student.includes('M034.Review = factory'), false, 'Student bundle must never include Review factory');

new Script(student, { filename: 'm034-student.platform.js' });
writeFileSync(join(runtime, 'm034-student.platform.js'), student);

const scriptNames = [
  'audio-controller.js',
  'synthetic-audio.js',
  'm034-waveform.js',
  'm034-media-assets.js',
  'm034-core.js',
  'm034-linkage.js',
  'm034-dictionaries.js',
  'm034-ui.js',
  'm034-i18n.js'
];
const scripts = scriptNames.map(name => read(name)).concat(student);
scripts.forEach((code, i) => new Script(code, { filename: scriptNames[i] || 'student.platform.js' }));
const template = JSON.parse(read('m034-template.json'));
const config = { templateGroups: template.groups || [] };
const templateGroups = JSON.stringify(config.templateGroups).replace(/</g, '\\u003c');
const bootstrap = `(function(){
  'use strict';
  var nonce = document.querySelector('meta[name="m034-channel"]').content;
  var expectedOrigin = document.querySelector('meta[name="m034-parent"]').content;
  var app = null, lastAnswer = '';
  function post(type, payload) { parent.postMessage({channel:'platform.m034.v1', nonce:nonce, type:type, payload:payload}, expectedOrigin === 'null' ? '*' : expectedOrigin); }
  window.addEventListener('message', function(event){
    if(event.source !== parent || event.origin !== expectedOrigin) return;
    var message = event.data;
    if(!message || message.channel !== 'platform.m034.v1' || message.nonce !== nonce) return;
    if (message.type === 'locale' && app) { app.setLanguage(message.payload); return; }
    if (message.type !== 'init') return;
    var data = message.payload;
    if(!data || !data.question || typeof data.attemptId !== 'string') return;
    try {
      if(app) app.destroy();
      M034.Student.init(M034, M034.UI);
      app = M034.Student.create(document.getElementById('m034-app'), {
        questions:[data.question], platformMode:true, preview:true,
        language:data.language, audioBlob:data.audioBlob, onLanguageChange:function(language){post('locale', language);},
        readOnly:data.readOnly === true, attemptId:data.attemptId, answerSnapshot:data.answer || null,
        config:{mediaDir:'blob',templateGroups:${templateGroups}},
        onAnswerChange:function(answer){
          var serialized = JSON.stringify(answer);
          if(serialized !== lastAnswer){ lastAnswer = serialized; post('change', serialized); }
        }
      });
      post('initialized', {questionVersionId:data.question.questionVersionId});
    } catch(error) { post('error', String(error.message || error)); }
  });
  post('ready', null);
})();`;
new Script(bootstrap, { filename: 'frame-bootstrap.js' });
const escapedScript = code => code.replace(/<\/script/gi, '<\\/script');
const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; media-src blob:; img-src data: blob:; connect-src blob: data:; object-src 'none'; base-uri 'none'; form-action 'none';";
const html = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
  + '<meta name="m034-channel" content="__M034_CHANNEL__"><meta name="m034-parent" content="__M034_PARENT__">'
  + '<meta http-equiv="Content-Security-Policy" content="' + csp + '">'
  + '<style>' + read('app.css') + '\nbody{margin:0;background:#f7f5f5}.m034-actions{position:sticky;bottom:0}</style></head><body><div id="m034-app"></div>'
  + scripts.map(code => '<script>' + escapedScript(code) + '</script>').join('\n')
  + '<script>' + escapedScript(bootstrap) + '</script></body></html>';
writeFileSync(join(root, 'lib/m034/frame-runtime.ts'), '// Generated review-only M034 BeatHamster v7 adapter. No administrator code or answers.\nexport const M034_FRAME_RUNTIME = ' + JSON.stringify(html) + ';\n');
writeFileSync(join(runtime, 'm034-core.cjs'), read('m034-core.js'));
writeFileSync(join(runtime, 'm034-core.d.cts'), `declare const core: {
  validateM034Question(value: unknown): {ok:boolean; errors: {code:string;path:string;messageZh?:string}[]};
  projectExamQuestion(value: unknown): Record<string, unknown>;
  validateAnswerStructure(value: unknown, question: unknown): {ok:boolean; errors: {code:string;path:string;messageZh?:string}[]};
  validateCandidateAnswer(value: unknown, question: unknown): {ok:boolean; errors: {code:string;path:string;messageZh?:string}[]};
  sealAttempt(value: unknown): Record<string, unknown>;
};
export = core;
`);
console.log('Generated trusted candidate-only runtime:', Buffer.byteLength(html), 'bytes; no external network or admin module.');
