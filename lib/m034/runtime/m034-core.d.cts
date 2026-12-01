declare const core: {
  validateM034Question(value: unknown): {ok:boolean; errors: {code:string;path:string;messageZh?:string}[]};
  projectExamQuestion(value: unknown): Record<string, unknown>;
  validateAnswerStructure(value: unknown, question: unknown): {ok:boolean; errors: {code:string;path:string;messageZh?:string}[]};
  validateCandidateAnswer(value: unknown, question: unknown): {ok:boolean; errors: {code:string;path:string;messageZh?:string}[]};
  sealAttempt(value: unknown): Record<string, unknown>;
};
export = core;
