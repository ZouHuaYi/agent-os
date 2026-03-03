import { SkillContext } from "./types";

interface InternalSkillContext extends SkillContext {
  __dispatchToken?: symbol;
}

const DISPATCH_TOKEN = Symbol("skill_dispatch_token");

export function createDispatchContext(context: SkillContext): SkillContext {
  return {
    ...context,
    __dispatchToken: DISPATCH_TOKEN
  } as InternalSkillContext;
}

export function hasDispatchToken(context: SkillContext): boolean {
  return (context as InternalSkillContext).__dispatchToken === DISPATCH_TOKEN;
}
