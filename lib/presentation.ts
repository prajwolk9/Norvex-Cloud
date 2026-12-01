import { SKILL_GROUPS } from './profile-catalog';
import { isRole, type Role } from './types';

export type Language = 'en' | 'zh';
type Pair = readonly [string, string];
const contentPairs: Pair[] = [
 ['M034 Mock Test', 'M034 模拟测试'],
 ['M034 K-POP annotation trial', 'M034 K-POP 音乐标注试标'],
 ['K-POP audio annotation (9 segments)', 'K-POP 音乐标注（9 段）'],
 ['Listen to the track and review the starter annotations. Check the segment boundaries and labels before submitting.', '按原始预标注听辨并校对歌曲。核对结构切分与分段标注后提交。'],
 ['M034 music annotation training', 'M034 音乐标注项目实训'],

 ['Getting ready for data work', '基础能力示例'],
 ['Sample assessment for testing the platform. Not a validated hiring test.', '平台测试样题，不是经验证的招聘标准。'],
 ['Before you begin', '开始之前'],
 ['Read each instruction carefully. Save progress if your connection is interrupted.', '请仔细阅读说明，网络中断时保存进度。'],
 ['A task says “select only red objects”. Which item should you select?', '只选红色物体，应选哪项？'],
 ['Red apple', '红苹果'], ['Blue cup', '蓝杯子'], ['Both', '两项都选'],
 ['An upload failed. What should you do?', '上传失败后应该？'],
 ['Confirm failure and retry', '确认失败后重试'], ['Report it as completed', '直接报告完成'], ['Submit someone else’s file', '提交他人文件'],
 ['Which label matches the number 12?', '数字12对应哪个标签？'],
 ['Twelve', '十二'], ['Twenty', '二十'], ['Two', '二'],
 ['Project files are confidential. Where should you share them?', '保密项目文件应在哪里共享？'],
 ['Only the approved project channel', '仅授权项目渠道'], ['Public social media', '公开社交平台'], ['Any group chat', '任意群聊'],
 ['Text classification', '文本分类示例'], ['Human-reviewed sample exercise. Explain your reasoning.', '人工批改示例，请说明判断依据。'],
 ['Practice guide', '练习说明'],
 ['Positive: satisfaction. Negative: dissatisfaction. Neutral: factual description. Explain the wording that supports your choice.', '正向表示满意，负向表示不满，中性描述事实。请指出依据。'],
 ['Classify “The package arrived broken and I could not use it.” Explain why.', '判断“包裹破损，无法使用”的情感类别并说明原因。'],
 ['Classify “The box contains two cables.” Explain why.', '判断“盒内有两根线缆”的情感类别并说明原因。'],
 ['Project trial', '项目试标示例'], ['A small practice task for an invited sample project.', '受邀示例项目的小型练习。'],
 ['Project rule', '项目规则'],
 ['Label complaints about product quality as QUALITY and complaints about delivery as DELIVERY. Explain any ambiguity.', '产品质量问题标为QUALITY，配送问题标为DELIVERY。说明歧义。'],
 ['Label “The parcel came three days late, but the product works well.” Explain your choice.', '给“包裹晚到三天，但产品正常”分类并解释。'],
 ['Automatic scoring','客观题自动评分'],
];

const knownContent = new Map<string, Pair>();
for (const pair of contentPairs) {
 knownContent.set(pair[0], pair); knownContent.set(pair[1], pair);
 knownContent.set(`${pair[0]} / ${pair[1]}`, pair);
}
/** Translate only known built-in presentation strings. Never split arbitrary user text. */
export function displayContent(value:string, language:Language):string {
 const pair=knownContent.get(value);return pair?pair[language==='zh'?1:0]:value;
}
export function feedbackText(value:string,language:Language):string {
 return ['Automatic scoring / 客观题自动评分','Automatic scoring','客观题自动评分'].includes(value)?(language==='zh'?'客观题自动评分':'Automatic scoring'):value;
}

const roleLabels: Record<Role, Pair> = {
 candidate: ['Annotator', '标注员'],
 qa: ['QA Reviewer', 'QA 审核员'],
 manager: ['Administrator', '普通管理员'],
 admin: ['Super Administrator', '最高权限管理员'],
};
export function roleLabel(role: Role, language: Language): string {
 return roleLabels[role][language === 'zh' ? 1 : 0];
}

const states:Record<string,Pair>={
 basic:['Basic','基础'],professional:['Professional','专业'],trial:['Project trial','项目试标'],
 draft:['Draft','草稿'],submitted:['Awaiting review','等待审核'],graded:['Graded','已评分'],qualified:['Qualified','已通过'],needs_improvement:['Needs improvement','待提升'],
 invited:['Awaiting response','等待回应'],accepted:['Accepted','已接受'],declined:['Declined','已拒绝'],open:['Open','开放中'],closed:['Closed','已关闭'],
};
export function statusLabel(value:string,language:Language):string{return isRole(value)?roleLabel(value,language):states[value]?.[language==='zh'?1:0]??value;}
const knownSkills: Record<string, Pair> = {
 basic: ['Basic abilities', '基础能力'],
 'text-classification': ['Text classification', '文本分类'],
 'music-annotation': ['Music annotation', '音乐标注'],
 music_annotation: ['Music annotation', '音乐标注'],
 ...Object.fromEntries(
  SKILL_GROUPS.flatMap(group => group.skills.map(skill => [skill.value, [skill.en, skill.zh] as const]))
 ),
};
export function skillLabel(value:string,language:Language):string{
 return knownSkills[value]?.[language==='zh'?1:0]??value;
}

const messages:Record<string,string>={
 'If the address is eligible, an email with the next steps has been sent.':'如该邮箱符合条件，我们已发送后续操作邮件。',
 'Your email is already verified.':'你的邮箱已经通过验证。',
 'Invalid email or password.':'邮箱或密码不正确。',
 'This email is not registered yet. Please complete registration.':'该邮箱尚未注册，请先完成注册。',
 'This link is invalid or expired.':'链接无效或已过期，请重新申请。',
 'Use a password of at least 12 characters.':'请使用至少12个字符的密码。',
 'Provide a name of at most 100 characters.':'请填写不超过100个字符的姓名。',
 'Provide your name, a valid email, a password of at least 12 characters, and consent.':'请填写姓名、有效邮箱和至少12个字符的密码，并确认同意说明。',
 'Too many requests. Please try again later.':'操作过于频繁，请稍后重试。',
 'Email delivery is not configured. Contact the site administrator.':'邮件服务尚未配置，请联系管理员。',
 'Email delivery failed. Please try again later.':'邮件发送失败，请稍后重试。',
 'Email delivery requires a secure transport.':'邮件服务需要安全连接，请联系管理员。',
 'Email delivery requires a secure application URL.':'网站地址需要安全连接，请联系管理员。',
 'Authentication could not be completed. Please try again.':'账户操作未完成，请重试。',
 'Sign in to resend your verification email.':'请先登录，再重新发送验证邮件。',
 'Request origin is not allowed.':'请求来源无效，请刷新页面后重试。',
 'Invalid request origin.':'请求来源无效，请刷新页面后重试。',
 'Request body is too large.':'提交内容过大，请缩短内容后重试。',
 'Request too large.':'提交内容过大，请缩短内容后重试。',
 'Invalid JSON.':'提交格式无效，请刷新页面后重试。',
 'Invalid request.':'请求无效，请检查输入后重试。',
 'Method not allowed.':'当前操作不受支持。',
 'JSON required.':'提交格式无效，请刷新页面后重试。',
 'Unknown authentication action.':'账户操作不存在。',
 'The server could not complete this request. Please try again.':'服务器暂时无法完成操作，请重试。',
 'Failed to fetch':'网络连接失败，请检查网络后重试。',
 'Request failed. Please try again.':'请求失败，请重试。',
 'NetworkError when attempting to fetch resource.':'网络连接失败，请检查网络后重试。',
 'Load failed':'网络连接失败，请检查网络后重试。',
 'Assessment not found.':'测评不存在。','Attempt not found.':'测评记录不存在。','Invitation not found.':'邀请不存在。',
 'Project not found.':'项目不存在。',
 'Opportunity not found.':'招募机会不存在。','This opportunity is not open.':'该招募机会当前未开放。','Invalid status.':'状态值无效。',
 'Position created.':'职位已创建。','Position updated.':'职位已更新。',
 'Position published; it is now visible to candidates.':'职位已发布，候选人可见。',
 'Position closed; submitted applications are kept.':'职位已关闭；已提交的意向保留不变。',
 'Save or discard your edits before changing the position status.':'请先保存或放弃修改，再调整职位状态。',
 'Reading acknowledgment recorded. It is not a score or a qualification.':'已记录阅读确认。这不构成分数，也不构成资格。',
 'Assessment withdrawn; existing drafts and results are kept.':'测评已下架；已有草稿与结果保持不变。',
 'Assessment available again for new attempts.':'测评已重新上架，可发起新的尝试。',
 'Project closed. Existing invitations remain.':'项目已关闭。已有邀请保持不变。','Project reopened.':'项目已重新开放。',
 'You do not have permission.':'没有操作权限。','Verify your email before continuing.':'请先验证邮箱。',
 'A different reviewer must assess this work.':'必须由其他评审员评估该作业。',
 'Invalid material.':'学习材料格式无效。',
 'This attempt belongs to another participant.':'无法操作他人的测评记录。',
 'Invalid answers.':'答案格式无效。','Answer is too long.':'答案过长，请缩短后重试。','Invalid choice.':'请选择有效选项。',
 'Missing project invitation.':'缺少对应的项目邀请。','This project is closed.':'该项目已关闭。','Project is closed.':'项目已关闭。',
 'Project places are full. Review capacity before grading.':'项目名额已满，请先检查容量再评分。',
 'Invalid assessment kind.':'请选择有效的测评类型。','Add 1–30 questions.':'请添加1至30道题目。','Invalid question.':'题目格式无效。',
 'Question IDs must be unique and non-reserved.':'题目标识重复或不可用，请重新添加题目。','Invalid question type.':'请选择有效的题型。',
 'Add 2–8 choices.':'请添加2至8个选项。','Choose a valid answer key and unique options.':'请确保选项不重复，并选择有效的正确答案。',
 'Question points must total 100.':'题目总分须为100。','Material links must use HTTPS.':'学习材料链接须使用HTTPS安全地址。',
 'Production requires a clean data directory without development samples.':'正式环境不能使用含示例题的数据目录，请联系管理员。',
 'Sign in to continue.':'请先登录。','Please confirm consent.':'请先确认同意说明。','Assessment not available.':'该测评暂不可用。',
 'A project invitation is required.':'需要先获得对应项目的邀请。','Complete your profile first.':'请先完善资料。','Assessment is not published.':'该测评尚未发布。',
 'Sample assessments are only available in development.':'示例测评仅在开发环境提供。','Complete the basic assessment first.':'请先通过基础测评。',
 'Accept the matching project invitation first.':'请先接受对应项目的邀请。','Your submission is awaiting review.':'你的提交正在等待审核。',
 'You have already passed this assessment.':'你已经通过该测评。','Attempt limit reached. Contact the coordinator for review.':'已达到次数上限，请联系协调员复核。',
 'Submitted answers cannot be edited.':'已提交的答案无法修改。','Revision conflict: a newer draft was saved. Reload before saving.':'草稿版本冲突，请重新加载已保存的版本。',
 'Please answer every question before submitting.':'请完成所有题目后再提交。',
 'Invalid response.':'请选择有效的回应。','Not your invitation.':'无法操作他人的邀请。','Invitation already answered.':'该邀请已经回应。',
 'Choose an authorized reviewer.':'请选择已获授权的审核员。','Only submitted work can be assigned.':'只能分配已提交的作业。',
 'This review is not assigned to you.':'该作业未分配给你审核。','This work is not pending review.':'该作业不处于待审核状态。',
 'Select a published trial for the same skill.':'请选择对应技能的已发布试标题。','Open project not found.':'未找到开放中的项目。',
 'Choose a verified participant.':'请选择已验证邮箱的参与者。','The person is not qualified for this skill.':'该人员尚未通过所需技能测评。',
 'Invalid role.':'请选择有效的角色。','Account not found.':'账号不存在。','The last administrator cannot be removed.':'必须保留至少一名管理员。',
 'Invalid talent filters.':'人才筛选条件无效。','Invalid published value.':'发布状态值无效。','Invalid project status.':'项目状态无效。','Invalid version.':'版本号无效，请刷新后重试。',
 'This assessment is not assigned to you.':'该测评未分配给你。','This assessment has no learning materials.':'该测评没有学习材料。',
 'Assessment version mismatch. Reload the materials.':'内容已更新，请重新加载。',
 'Endpoint not found.':'操作入口不存在。','The request could not be completed. Please try again.':'操作未完成，请稍后重试。',
 'Verify your email before uploading.':'请先验证邮箱再上传。','Files can only be added to a draft.':'只能向草稿添加附件。','Maximum file size is 5 MiB.':'单个文件不能超过5 MiB。',
 'Attachment limit reached for this attempt.':'本次测评的附件数量或总大小已达上限。',
 'Your attachment storage limit has been reached. Contact the coordinator.':'附件存储空间已达上限，请联系协调人员。',
 'Invalid upload.':'上传无效，请重试。','Choose a nonempty file up to 5 MiB.':'请选择非空且不超过5 MiB的文件。',
 'File type or contents are not supported. Use PDF, TXT, PNG, JPEG, WAV, or MP3.':'文件格式或内容不受支持，请使用PDF、TXT、PNG、JPEG、WAV或MP3。',
 'The draft changed. Reload and try again.':'草稿已改变，请重新加载后重试。','File not found.':'文件不存在或无权访问。','File unavailable.':'文件暂不可用。',
 'Email verified. You can sign in.':'邮箱已验证，可以登录。','Unable to load':'加载失败',
 'A 6-digit verification code has been sent. It expires in 10 minutes.':'6 位验证码已发送，10 分钟内有效。',
 'This email is already registered. Please sign in.':'该邮箱已注册，请直接登录。',
 'This code is invalid or has expired. Request a new one.':'验证码无效或已过期，请重新获取。',
 'The verification code is incorrect.':'验证码不正确。',
 'Enter the 6-digit code from your email.':'请输入邮件中的 6 位验证码。',
 'Enter a valid email address.':'请输入有效的邮箱地址。',
 'Please accept the data processing terms.':'请先确认数据处理说明。',
 'A new verification code has been sent. The previous code is no longer valid.':'新的验证码已发送，旧验证码已失效。',
 'Submission received. Your work is awaiting review.':'已收到提交，等待审核。','Automatic scoring':'客观题自动评分',
 'Profile saved.':'档案已保存。',
 'Answers saved to your account. They have not been submitted.':'答案已保存到账户，尚未提交。',
 'Assessment submitted and graded. See your result below.':'测评已提交并评分，请查看下方结果。',
 'Assessment submitted. Your answers are awaiting review.':'测评已提交，答案等待审核。',
 'File uploaded to your account.':'文件已上传到账户。',
 'Invitation accepted. You can now start the project trial.':'已接受邀请，可以开始项目试标。',
 'Invitation declined.':'已拒绝邀请。',
 'Password updated. Return to sign in.':'密码已更新，请返回登录。',
 'Reviewer assigned.':'已指定评审员。','Review submitted.':'评审已提交。','Assessment published.':'测评已发布。','Project created.':'项目已创建。','Invitation recorded.':'邀请已记录。','Direct trial assigned.':'已直接派发测试题，对方可直接登录作答。','Access updated.':'权限已更新。',
};
const messagePairs=new Map<string,Pair>();
for(const [en,zh] of Object.entries(messages)){messagePairs.set(en,[en,zh]);messagePairs.set(zh,[en,zh]);}
const fields:Record<string,string>={country:'国家',city:'城市',languages:'语言',timezone:'时区',device:'设备',availability:'可参与时间',title:'标题',description:'说明',skill:'技能',feedback:'反馈',question:'题目',choice:'选项','material title':'材料标题','assessment ID':'测评编号','invitation ID':'邀请编号',reviewer:'审核员',trial:'试标题',person:'人员','incentive terms':'报酬说明',points:'分值','pass score':'通过分数','attempt limit':'次数上限',places:'名额',score:'评分',version:'版本',summary:'摘要',requirements:'任职要求',location:'地点',commitment:'投入时间',compensation:'报酬说明'};
/** For platform-authored messages only, never apply to participants' free text. */
export function systemText(value:string,language:Language):string {
 if(!value)return value;
 const exact=messagePairs.get(value);if(exact)return exact[language==='zh'?1:0];
 const dual=value.match(/^([\s\S]*?) \/ ([\u3400-\u9fff][\s\S]*)$/);
 if(dual&&messages[dual[1]])return language==='zh'?messages[dual[1]]:dual[1];
 if(value.startsWith('Please check ')) {const field=value.slice(13).split('. / ')[0].replace(/\.$/,'');return language==='zh'?`请检查${fields[field]??'输入内容'}。`:`Please check ${field}.`;}
 const invalid=value.match(/^Invalid (.+)\.$/);if(invalid&&fields[invalid[1]])return language==='zh'?`${fields[invalid[1]]}无效，请检查。`:value;
 const invitePrefix='Project invitation / 项目邀请: ';
 if(value.startsWith(invitePrefix))return `${language==='zh'?'项目邀请':'Project invitation'}: ${displayContent(value.slice(invitePrefix.length),language)}`;
 const directPrefix='Direct trial assigned / 已直接分配项目测试: ';
 if(value.startsWith(directPrefix))return `${language==='zh'?'已直接分配项目测试':'Direct trial assigned'}: ${displayContent(value.slice(directPrefix.length),language)}`;
 const grade=value.match(/^([\s\S]*): (Passed \/ 已通过|Feedback available \/ 查看反馈)\. ([\s\S]*)$/);
 if(grade)return `${displayContent(grade[1],language)}: ${language==='zh'?(grade[2].startsWith('Passed')?'已通过':'查看反馈'):(grade[2].startsWith('Passed')?'Passed':'Feedback available')}. ${feedbackText(grade[3],language)}`;
 if(/^Request failed \(\d+\)$/.test(value))return language==='zh'?'操作未完成，请重试。':value;
 return displayContent(value,language);
}
