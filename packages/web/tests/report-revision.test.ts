import { describe, expect, test } from "bun:test";
import { planReportRevision, canRedraftReport } from "../src/api/lib/report-revision";
import { finaliseProblem, deliveryProblem } from "../src/api/lib/delivery-policy";

const oldTime = new Date("2026-12-01T12:00:00Z");
const now = new Date("2026-12-14T05:30:00Z");
const stamp = {createdAt:oldTime,updatedAt:oldTime};
const report = {
  ...stamp, id:"source",propertyId:"property",userId:"owner",type:"check_out",reference:"CO-ORIG",status:"signed",
  tenancyId:"tenancy",tenancyTenantName:"Fictional Tenant",tenancyTenantEmail:null,baseReportId:"check-in",
  inspectionDate:oldTime,clerkName:"Fictional Clerk",clerkEmail:null,tenantPresent:true,weather:"Cloudy",
  generalCondition:null,generalCleanliness:null,maintenanceIssues:null,tenantObservations:null,
  summaryNotes:"Original notes",reportLogo:null,pdfKey:"signed-original.pdf",pdfGeneratedAt:oldTime,
  completedAt:oldTime,lockedAt:oldTime,
};
const stampRow = {...stamp,reportId:report.id};
const sample = {
  report,
  rooms:[{...stampRow,id:"room",name:"Hall",roomType:"hall",sortOrder:0,condition:"good",cleanliness:"clean",notes:"Marked edge",completed:true}],
  items:[{...stampRow,id:"item",roomId:"room",name:"Door",sortOrder:0,quantity:1,condition:"good",cleanliness:"clean",description:null,notes:null,changeStatus:"changed",previousItemId:"old-item"}],
  meters:[{...stampRow,id:"meter",meterType:"gas",serialNumber:null,reading:"123",location:null,notes:null}],
  keys:[{...stampRow,id:"key",description:"Front door",quantity:2,notes:null}],
  alarms:[{...stampRow,id:"alarm",alarmType:"smoke",location:"Hall",status:"working",notes:null}],
  photos:[{
    ...stampRow,id:"photo",propertyId:report.propertyId,roomId:"room",itemId:"item",meterId:null,keyId:null,alarmId:null,
    storageKey:"owner/properties/property/reports/source/ph_original.jpg",thumbKey:"owner/properties/property/reports/source/ph_original_thumb.jpg",
    contentType:"image/jpeg",width:100,height:100,size:45,caption:"Edge detail",sortOrder:0,clientId:"phone-123",
  }],
};
describe("report redrafting",()=>{
  test("creates a separate unsigned report and cannot finalise or send it with old signatures",()=>{
    const before = structuredClone(sample);
    const draft = planReportRevision(sample,"revision",now);
    expect(sample).toEqual(before);
    expect(draft.report).toMatchObject({id:"revision",status:"draft",lockedAt:null,completedAt:null,pdfKey:null,pdfGeneratedAt:null,tenancyId:"tenancy",baseReportId:"check-in",inspectionDate:oldTime});
    expect(draft.report.reference).not.toEqual(sample.report.reference);
    expect(draft).not.toHaveProperty("signatures");
    expect(draft).not.toHaveProperty("tenantReview");
    expect(draft).not.toHaveProperty("publication");
    expect(deliveryProblem(draft.report,[],"final",null)).toContain("Complete");
    expect(finaliseProblem({...draft.report,status:"completed"},[])).toContain("must sign");
  });
  test("relinks every evidence group and reuses original and thumbnail storage keys",()=>{
    const [p] = sample.photos;
    const draft=planReportRevision({...sample,photos:[
      p!, {...p!,id:"meter-photo",itemId:null,roomId:null,meterId:"meter"},
      {...p!,id:"key-photo",itemId:null,roomId:null,keyId:"key"}, {...p!,id:"alarm-photo",itemId:null,roomId:null,alarmId:"alarm"},
      {...p!,id:"cover",itemId:null,roomId:null,clientId:"mid-term-cover"},
    ]},"revision",now);
    expect(draft.items[0]?.roomId).toEqual(draft.rooms[0]?.id);
    expect(draft.items[0]?.previousItemId).toEqual("old-item");
    expect(draft.photos[0]).toMatchObject({reportId:"revision",roomId:draft.rooms[0]?.id,itemId:draft.items[0]?.id,clientId:null,caption:"Edge detail"});
    expect(draft.photos[1]?.meterId).toEqual(draft.meters[0]?.id);
    expect(draft.photos[2]?.keyId).toEqual(draft.keys[0]?.id);
    expect(draft.photos[3]?.alarmId).toEqual(draft.alarms[0]?.id);
    expect(draft.photos[4]?.clientId).toEqual("mid-term-cover");
    expect(draft.photoKeys).toEqual([p!.storageKey,p!.thumbKey]);
    expect(draft.photos).toHaveLength(5);
    for(const photo of draft.photos) {
      expect(photo.id).not.toBe(p!.id);
      expect(photo.storageKey).toBe(p!.storageKey);
      expect(photo.thumbKey).toBe(p!.thumbKey);
    }
    draft.photos[0]!.caption = "Revised caption";
    expect(p!.caption).toBe("Edge detail");
    const again=planReportRevision({...draft,report:{...draft.report,status:"completed"}},"second-revision",now);
    expect(again.photoKeys).toEqual(draft.photoKeys);
  });
  test("does not drop evidence or silently reassign missing items",()=>{
    expect(()=>planReportRevision({...sample,items:[]},"revision",now)).toThrow("missing report entry");
    expect(()=>planReportRevision({...sample,photos:[{...sample.photos[0]!,propertyId:"unrelated"}]},"revision",now)).toThrow("does not belong");
    expect(()=>planReportRevision({...sample,photos:[{...sample.photos[0]!,storageKey:"other/properties/property/reports/source/ph_a.jpg"}]},"revision",now)).toThrow("does not belong");
    expect(()=>planReportRevision({...sample,photos:[{...sample.photos[0]!,storageKey:"owner/properties/unrelated/reports/source/ph_a.jpg"}]},"revision",now)).toThrow("does not belong");
    expect(canRedraftReport({status:"draft",lockedAt:null},false,false)).toBe(false);
    expect(canRedraftReport({status:"draft",lockedAt:null},true,false)).toBe(true);
    expect(canRedraftReport({status:"draft",lockedAt:null},false,true)).toBe(true);
    expect(canRedraftReport({status:"completed",lockedAt:null},false,false)).toBe(true);
  });
});
