import {test,expect} from "bun:test";
import {keyboardOverlap,revealOffset} from "../lib/keyboard-layout";
test("avoid double shrinking a resized Android window",()=>{expect(keyboardOverlap(800,500)).toBe(300);expect(keyboardOverlap(500,500)).toBe(0);expect(keyboardOverlap(800,null)).toBe(0);});
test("reveal an obscured focused field and preserve an already visible field",()=>{expect(revealOffset(100,470,60,80,500)).toBe(150);expect(revealOffset(100,200,60,80,500)).toBe(100);expect(revealOffset(100,90,60,80,500)).toBe(90);expect(revealOffset(0,90,600,80,500)).toBe(0);});
