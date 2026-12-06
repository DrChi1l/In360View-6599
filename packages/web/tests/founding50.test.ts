import { expect, test } from "bun:test";
import { foundingPosition,tokenInput,waitlistInput } from "../src/api/lib/founding50";
const valid={firstName:" Test ",email:" DEMO@Example.com ",role:"clerk"};
test("normalises an email before storage and limits signup data",()=>{
 expect(waitlistInput.parse(valid)).toEqual({firstName:"Test",email:"demo@example.com",role:"clerk",practice:false});
 expect(waitlistInput.safeParse({...valid,role:"admin"}).success).toBe(false);
 expect(waitlistInput.safeParse({...valid,otherEmail:"extra@example.com"}).success).toBe(false);
 expect(waitlistInput.safeParse({...valid,firstName:"Test\nName"}).success).toBe(false);
 expect(waitlistInput.safeParse({...valid,device:"android",practice:true}).success).toBe(true);
});
test("only the first 50 unique confirmed positions are founding members",()=>{
 expect([0,1,50,51].map(foundingPosition)).toEqual([false,true,true,false]);
});
test("confirmation accepts only a single fixed-length URL-safe token",()=>{
 expect(tokenInput.safeParse({token:"x".repeat(43)}).success).toBe(true);
 expect(tokenInput.safeParse({token:"x".repeat(44)}).success).toBe(false);
 expect(tokenInput.safeParse({token:"\"".repeat(43)}).success).toBe(false);
});
