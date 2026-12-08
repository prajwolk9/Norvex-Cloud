import type { T2 } from "../learn-content";

export type Box = { x: number; y: number; w: number; h: number };

// Scene is drawn in a 480 x 300 box. Each target box is the "correct" answer.
export const boxTargets: { label: T2; box: Box }[] = [
  { label: ["the red ball", "红色的球"], box: { x: 224, y: 188, w: 52, h: 52 } },
  { label: ["the car (include the wheels)", "那辆车（包括车轮）"], box: { x: 30, y: 150, w: 150, h: 90 } },
  { label: ["the whole tree (leaves and trunk)", "整棵树（树叶和树干）"], box: { x: 332, y: 76, w: 108, h: 164 } },
];

export type TapItem = { e: string; name: T2; yes: boolean };
export const tapRounds: { prompt: T2; items: TapItem[] }[] = [
  { prompt: ["Tap every vehicle.", "点选所有交通工具。"], items: [
    { e: "🚗", name: ["Car", "汽车"], yes: true }, { e: "🌳", name: ["Tree", "树"], yes: false },
    { e: "🚲", name: ["Bicycle", "自行车"], yes: true }, { e: "🐶", name: ["Dog", "狗"], yes: false },
    { e: "🚌", name: ["Bus", "公交车"], yes: true }, { e: "🏠", name: ["House", "房子"], yes: false },
    { e: "✈️", name: ["Aeroplane", "飞机"], yes: true }, { e: "🍎", name: ["Apple", "苹果"], yes: false },
  ] },
  { prompt: ["Tap every animal.", "点选所有动物。"], items: [
    { e: "🐱", name: ["Cat", "猫"], yes: true }, { e: "🚗", name: ["Car", "汽车"], yes: false },
    { e: "🐟", name: ["Fish", "鱼"], yes: true }, { e: "🌷", name: ["Flower", "花"], yes: false },
    { e: "🐘", name: ["Elephant", "大象"], yes: true }, { e: "🏠", name: ["House", "房子"], yes: false },
    { e: "🦋", name: ["Butterfly", "蝴蝶"], yes: true }, { e: "⚽", name: ["Ball", "球"], yes: false },
  ] },
];

export const reviewRule: T2 = [
  "Guideline: label the main object as Animal, Vehicle, Plant or Building.",
  "说明：把主要物体标为 动物、交通工具、植物 或 建筑。",
];
export const reviewItems: { e: string; label: T2; ok: boolean; fix: T2 }[] = [
  { e: "🐱", label: ["Animal", "动物"], ok: true, fix: ["", ""] },
  { e: "🌷", label: ["Plant", "植物"], ok: true, fix: ["", ""] },
  { e: "🚲", label: ["Building", "建筑"], ok: false, fix: ["A bicycle is a Vehicle.", "自行车属于交通工具。"] },
  { e: "🏠", label: ["Building", "建筑"], ok: true, fix: ["", ""] },
  { e: "🐘", label: ["Vehicle", "交通工具"], ok: false, fix: ["An elephant is an Animal.", "大象属于动物。"] },
  { e: "🚌", label: ["Vehicle", "交通工具"], ok: true, fix: ["", ""] },
];

export const sentiments: { text: T2; answer: number; why: T2 }[] = [
  { text: ["“I love this phone, the camera is amazing.”", "“我太喜欢这部手机了，相机好棒。”"], answer: 0, why: ["Clearly positive.", "明显是积极的。"] },
  { text: ["“The package arrived broken.”", "“包裹到的时候是坏的。”"], answer: 1, why: ["A complaint, so negative.", "这是抱怨，属于消极。"] },
  { text: ["“The meeting is at 3 pm on Tuesday.”", "“会议在周二下午 3 点。”"], answer: 2, why: ["A plain fact with no feeling, so neutral.", "只是陈述事实，没有情绪，属于中性。"] },
  { text: ["“Great food, but we waited an hour for it.”", "“食物很棒，但我们等了一个小时。”"], answer: 3, why: ["Good and bad together, so mixed.", "既有好的也有不好的，属于混合。"] },
  { text: ["“Not bad at all.”", "“还不错呢。”"], answer: 0, why: ["“Not bad at all” is a mild compliment, so positive. Watch out for negative words that flip the meaning.", "“还不错”是一句温和的称赞，属于积极。要留意会反转含义的否定词。"] },
];
export const sentimentLabels: T2[] = [["Positive", "积极"], ["Negative", "消极"], ["Neutral", "中性"], ["Mixed", "混合"]];