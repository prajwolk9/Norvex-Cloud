// All Learn-page text lives here as [English, Chinese] pairs, so it is easy to edit.
export type T2 = [string, string];

export const lesson = {
  eyebrow: ["Learn", "学习中心"] as T2,
  title: ["New to AI annotation? Start here.", "刚接触 AI 标注？从这里开始。"] as T2,
  intro: [
    "No experience needed. In about 20 minutes you will understand what annotation is, what the work looks like, and the habits that make someone good at it. Then try the practice quiz.",
    "无需任何经验。大约 20 分钟，你就能了解什么是标注、工作是什么样的，以及做好这份工作的习惯。然后试试练习题。",
  ] as T2,
  what: {
    title: ["What is data annotation?", "什么是数据标注？"] as T2,
    body: [
      ["AI systems learn from examples, a bit like a child learns by being shown things and told what they are. Annotation is the work of describing those examples correctly: saying what is in a photo, what is said in a recording, or what a sentence means.", "AI 系统通过示例来学习，就像孩子通过看到事物并被告知它们是什么来学习。标注就是正确描述这些示例的工作：说明照片里有什么、录音里说了什么、一句话是什么意思。"],
      ["Each correct label is a lesson for the model. A careless label teaches the wrong lesson, which is why careful, consistent work matters more than speed.", "每一个正确的标注都是给模型上的一课。粗心的标注会教错东西，所以细致、一致比速度更重要。"],
    ] as T2[],
    example: ["Example: a photo shows a dog on a sofa. Your label might be “dog” and “sofa”. After thousands of such labels, a model learns to recognise dogs and sofas in new photos.", "例子：一张照片里有一只狗坐在沙发上。你的标注可能是“狗”和“沙发”。经过成千上万次这样的标注，模型就学会了在新照片中识别狗和沙发。"] as T2,
  },
  kinds: {
    title: ["Kinds of work you may see", "你可能会遇到的工作类型"] as T2,
    items: [
      [["Images and video", "图像与视频"], ["Label what appears, mark objects, or check a label someone else made.", "标注画面中出现的内容、框选物体，或检查他人的标注。"]],
      [["Audio and music", "音频与音乐"], ["Listen and tag what you hear: instruments, speech, mood or quality.", "听音频并标注听到的内容：乐器、语音、情绪或质量。"]],
      [["Text", "文本"], ["Read sentences and label their meaning, tone or topic.", "阅读句子并标注其含义、语气或主题。"]],
      [["Rating AI answers", "评价 AI 回答"], ["Compare answers and choose which is more accurate and helpful.", "比较多个回答，选出更准确、更有帮助的一个。"]],
      [["Data collection", "数据采集"], ["Create new material by following clear instructions, such as recording or capturing in a set way.", "按照明确说明创作新素材，例如按指定方式录音或拍摄。"]],
      [["Quality review", "质量审核"], ["Check other people’s work for mistakes so the final data is reliable.", "检查他人的工作是否有错误，确保最终数据可靠。"]],
    ] as [T2, T2][],
  },
  day: {
    title: ["What a work session looks like", "一次工作是什么样的"] as T2,
    steps: [
      ["Read the project guidelines", "阅读项目说明"],
      ["Do a small batch carefully", "认真完成一小批任务"],
      ["Check your work against the rules", "对照规则检查自己的工作"],
      ["Ask the team when something is unclear", "遇到不清楚的地方向团队提问"],
      ["Submit, then learn from the quality check", "提交，并从质检反馈中学习"],
    ] as T2[],
  },
  habits: {
    title: ["Four habits of good annotators", "优秀标注员的四个习惯"] as T2,
    items: [
      [["Read the guidelines first", "先读说明"], ["Most mistakes come from a missed rule. Re-read when a task feels unclear.", "大多数错误来自漏看规则。任务不清楚时，请再读一遍。"]],
      [["Be consistent", "保持一致"], ["Similar examples should get the same label every time.", "相似的示例每次都应得到相同的标注。"]],
      [["Ask, don’t guess", "有疑问就问，不要猜"], ["A short question early saves a lot of rework later.", "早点问一个简短的问题，可以省去之后大量返工。"]],
      [["Quality before speed", "质量先于速度"], ["Only work that passes the quality check is eligible for payment.", "只有通过质量检查的工作才有资格获得付款。"]],
    ] as [T2, T2][],
  },
};

export type Question = { rule?: T2; q: T2; options: T2[]; answer: number; why: T2 };

export const questions: Question[] = [
  { rule: ["Label every bicycle if more than half of it is visible.", "只要自行车露出超过一半，就要标注。"],
    q: ["A photo shows 4 bicycles: two fully visible, one about 70% visible behind a pole, and one where only a wheel (about 10%) peeks out. How many do you label?", "一张照片里有 4 辆自行车：两辆完全可见，一辆躲在柱子后面但露出约 70%，还有一辆只露出一个车轮（约 10%）。你应该标注几辆？"],
    options: [["2", "2"], ["3", "3"], ["4", "4"], ["1", "1"]], answer: 1,
    why: ["Three: the two full ones and the 70% one. The wheel is under half visible, so the rule says not to label it. Following the exact rule keeps everyone’s labels the same.", "三辆：两辆完整的加上露出 70% 的那辆。车轮露出不到一半，按规则不用标注。严格遵守规则能让所有人的标注保持一致。"] },
  { rule: ["Label the overall feeling of the whole message: Positive, Negative, Neutral or Mixed.", "标注整条信息的整体情绪：积极、消极、中性或混合。"],
    q: ["“The delivery was two days late, but the support team fixed it quickly and kindly.” Which label fits?", "“快递晚了两天，但客服很快、很友善地解决了问题。”哪个标签合适？"],
    options: [["Positive", "积极"], ["Negative", "消极"], ["Neutral", "中性"], ["Mixed", "混合"]], answer: 3,
    why: ["Mixed. The sentence has a negative part (late) and a positive part (fixed quickly), and neither clearly wins.", "混合。这句话既有消极部分（晚了），也有积极部分（很快解决），且没有哪一方明显占优。"] },
  { rule: ["Tag only musical instruments you can clearly hear. Ignore voices and noise.", "只标注你能清楚听到的乐器，忽略人声和噪音。"],
    q: ["A clip has a piano, a person humming along, a dog barking in the background and a clearly audible drum. Which tags do you add?", "一段音频里有钢琴、有人跟着哼唱、背景里有狗叫，还有清晰可听的鼓声。你应该添加哪些标签？"],
    options: [["Piano and drum", "钢琴和鼓"], ["Piano, humming and drum", "钢琴、哼唱和鼓"], ["Piano only", "只有钢琴"], ["Piano, drum and dog", "钢琴、鼓和狗叫"]], answer: 0,
    why: ["Piano and drum. Humming is a voice and the dog is noise, and the rule says to ignore both.", "钢琴和鼓。哼唱属于人声，狗叫属于噪音，规则要求忽略这两者。"] },
  { rule: ["Prefer the answer that is correct and directly answers the question.", "优先选择正确且直接回答问题的答案。"],
    q: ["Question: “What is the capital of Nepal?” Answer A: “Nepal is a country in South Asia with many mountains and lovely lakes.” Answer B: “Kathmandu.” Which is better?", "问题：“尼泊尔的首都是哪里？”回答 A：“尼泊尔是南亚的一个国家，有许多山脉和美丽的湖泊。”回答 B：“加德满都。”哪个更好？"],
    options: [["A, because it is longer", "A，因为更长"], ["Both are equally good", "两者一样好"], ["B, because it answers directly and correctly", "B，因为它直接且正确地回答了问题"], ["Neither", "都不好"]], answer: 2,
    why: ["B. Longer is not better. Answer A is true but never answers the question.", "B。更长不等于更好。回答 A 虽然正确，但没有回答问题。"] },
  { q: ["You meet an example that the guidelines do not cover, and you are not sure which label is right. What is the best thing to do?", "你遇到一个说明里没有涉及的示例，不确定该用哪个标签。最好的做法是什么？"],
    options: [["Guess quickly and move on", "快速猜一个，继续下一个"], ["Ask the team, or flag it if the project allows, before continuing", "先向团队提问（或按项目要求标记），再继续"], ["Skip every similar example", "跳过所有类似的示例"], ["Pick the label you used last time without checking", "不核对，直接用上次的标签"]], answer: 1,
    why: ["Ask or flag it. A guess can repeat across hundreds of items, and a short question early saves rework later.", "提问或标记。一个猜测可能在上百条数据中重复出现，早点问一句可以省去后面的返工。"] },
  { q: ["This morning you labelled an example “Negative”. This afternoon a nearly identical one appears and you feel like choosing “Neutral” this time. What do you do?", "今天上午你把一个示例标为“消极”。下午出现了一个几乎一样的示例，你想这次标成“中性”。你应该怎么做？"],
    options: [["Go with how you feel now", "按现在的感觉来"], ["Choose randomly", "随机选择"], ["Check the guideline and apply the same rule as before so labels stay consistent", "对照说明，沿用之前的规则，保持标注一致"], ["Leave it blank", "留空"]], answer: 2,
    why: ["Check the rule and stay consistent. Models learn from patterns, so the same kind of example should always get the same label.", "查看规则并保持一致。模型从规律中学习，同类示例应当始终得到相同的标签。"] },
  { q: ["Payment is only for work that passes the quality check. Which plan is best?", "只有通过质量检查的工作才会付款。哪种做法最好？"],
    options: [["Go as fast as possible, since more items means more pay", "越快越好，数量越多报酬越多"], ["Work at a pace where you can stay accurate and consistent", "按能保持准确和一致的节奏工作"], ["Submit everything at the very last minute", "拖到最后一刻再统一提交"], ["Skip the instructions to save time", "为了省时间不看说明"]], answer: 1,
    why: ["Accurate and consistent. Rejected items do not count, so rushing usually costs more than it saves.", "准确且一致。被拒绝的条目不计入，赶工通常得不偿失。"] },
  { rule: ["All project material is confidential. Do not copy, save or share it.", "所有项目资料均属保密，不得复制、保存或分享。"],
    q: ["While working you notice a real person’s phone number in a text. What do you do?", "工作中你在一段文字里看到了一个真实的电话号码。你应该怎么做？"],
    options: [["Save it in case it is useful later", "先存下来，以后可能有用"], ["Post it in a group chat to ask what to do", "发到群聊里问大家怎么办"], ["Do not copy or share it; do the task as instructed and ask the team if you are unsure", "不复制也不分享；按说明完成任务，不确定就问团队"], ["Call the number to check it is real", "打电话确认是否真实"]], answer: 2,
    why: ["Never copy or share project data. Follow the task instructions, and ask the team privately if you are unsure.", "绝不复制或分享项目数据。按任务说明操作，不确定时私下询问团队。"] },
  { rule: ["Do not use AI tools to produce answers.", "不得使用 AI 工具生成答案。"],
    q: ["You are tired, and a chatbot could finish the task in seconds. What do you do?", "你很累，聊天机器人几秒钟就能完成任务。你应该怎么做？"],
    options: [["Use the chatbot, since nobody will notice", "用聊天机器人，反正没人会发现"], ["Use it for only half of the items", "只对一半条目使用"], ["Do the work yourself, and take a short break if you are tired", "自己完成，累了就休息一下"], ["Use it and change a few words", "先用它，再改几个词"]], answer: 2,
    why: ["Do it yourself. The rule is clear, and the project needs your own judgement. Take a break instead.", "自己完成。规则很明确，项目需要的是你自己的判断。累了就休息一下。"] },
  { q: ["After a quality check, a reviewer tells you some of your labels were wrong. What is the best response?", "质检后，审核员告诉你有些标注是错的。最好的回应是什么？"],
    options: [["Ignore it and carry on the same way", "不理会，继续照旧"], ["Read the feedback, fix the work, learn the rule, and ask if anything is unclear", "阅读反馈，修改工作，弄懂规则，不清楚就问"], ["Stop working on the project", "不再做这个项目"], ["Argue that the reviewer is wrong without checking", "不核对就反驳审核员"]], answer: 1,
    why: ["Feedback is how you improve. Fix it, learn the rule and ask if needed. Good annotators get better, and are invited to more projects.", "反馈是进步的途径。修改、弄懂规则，不清楚就问。优秀的标注员会不断进步，也会被邀请参加更多项目。"] },
];