import { expect, test } from "bun:test";
import { confirmedOverall, overallSuggestions } from "../src/shared/overall-assessment";

test("room suggestions match the most frequent recorded rating and do not infer an assessment",()=>{
  const rooms=[...Array(6).fill({condition:"good",cleanliness:"generally_clean"}),...Array(2).fill({condition:"fair",cleanliness:"fair"})];
  const s=overallSuggestions({},rooms);
  expect(s.generalCondition).toBe("good");expect(s.generalCleanliness).toBe("generally_clean");
  expect(s.condition.assessed).toBe(8);expect(s.total).toBe(8);
});
test("tie selects less favourable rating; absent, unsupported and N/A fields do not count",()=>{
  const s=overallSuggestions({},[{condition:"good",cleanliness:"clean"},{condition:"fair",cleanliness:"poor"},{condition:"na",cleanliness:"na"},{condition:"bogus"},{condition:null}]);
  expect(s.generalCondition).toBe("fair");expect(s.generalCleanliness).toBe("poor");
  expect(s.condition.assessed).toBe(2);expect(s.cleanliness.assessed).toBe(2);
});
test("saved explicit assessment takes priority; missing fields are independent",()=>{
  const s=overallSuggestions({generalCondition:"damaged"},[{condition:"good",cleanliness:"fair"}]);
  expect(s.generalCondition).toBe("damaged");expect(s.generalCleanliness).toBe("fair");
  expect(s.hasSavedCondition).toBe(true);expect(s.hasSavedCleanliness).toBe(false);
});
test("no assessed rooms leaves choices empty; explicit N/A is valid",()=>{
  const s=overallSuggestions({},[{condition:"na",cleanliness:null}]);
  expect(s.generalCondition).toBeNull();expect(s.generalCleanliness).toBeNull();
  expect(confirmedOverall(null,"clean")).toBeNull();expect(confirmedOverall("good","unrecorded")).toBeNull();
  expect(confirmedOverall("na","na")).toEqual({generalCondition:"na",generalCleanliness:"na"});
});
