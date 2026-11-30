import {expect,test} from "bun:test";
import {guruReply} from "../src/web/lib/guru-conversation";
test("Guru responds with curated guidance and relevant actions",()=>{
 expect(guruReply("How much does it cost?", "en").actions).toEqual(["prices"]);
 expect(guruReply("Can I track a booking?", "en").actions).toEqual(["bookings"]);
 expect(guruReply("¿Cómo puedo reservar?", "es").actions).toEqual(["book"]);
 expect(guruReply("What services do you offer?", "en",0).actions).toEqual(["book"]);
 expect(guruReply("unknown question", "en").actions).toEqual(["contact"]);
 expect(guruReply("Hello Guru!", "en").actions).toEqual([]);
 expect(guruReply("Muchas gracias", "es").actions).toEqual([]);
 expect(guruReply("anything", "en",99).actions).toEqual(["contact"]);
});
