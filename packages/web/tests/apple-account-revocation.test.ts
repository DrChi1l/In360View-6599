import { describe, expect, test } from "bun:test";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { appleRevocationConfig, openAppleRefreshToken, revokeAppleRefreshToken,
  sealAppleRefreshToken, verifiedAppleRefreshToken } from "../src/api/lib/apple-account-revocation";

const clientId = "com.example.fixture";
const config = { clientId, clientSecret: "fake.jwt.fixture", encryptionKey: Buffer.alloc(32, 0x68) };
const token = "fixture.refresh.token", subject = "fixture-apple-subject", owner = "fake-user";

describe("Apple revocation credential", () => {
  test("configuration must contain separate server secret and AES-256 key", () => {
    expect(appleRevocationConfig({})).toBeNull();
    expect(appleRevocationConfig({APPLE_REVOCATION_CLIENT_ID:clientId,APPLE_REVOCATION_CLIENT_SECRET:config.clientSecret,APPLE_REVOCATION_ENCRYPTION_KEY:"bad"})).toBeNull();
    expect(appleRevocationConfig({APPLE_REVOCATION_CLIENT_ID:clientId,APPLE_REVOCATION_CLIENT_SECRET:config.clientSecret,APPLE_REVOCATION_ENCRYPTION_KEY:config.encryptionKey.toString("hex")} as any)?.clientId).toBe(clientId);
  });
  test("encrypted token binds the account, Apple subject and service ID; tampering fails", () => {
    const first = sealAppleRefreshToken(token,owner,subject,config);
    const second = sealAppleRefreshToken(token,owner,subject,config);
    expect(first).not.toBe(second);
    expect(first).not.toContain(token);
    expect(openAppleRefreshToken(first,owner,subject,config)).toBe(token);
    expect(()=>openAppleRefreshToken(first,"other-user",subject,config)).toThrow();
    expect(()=>openAppleRefreshToken(first,owner,"other-subject",config)).toThrow();
    expect(()=>openAppleRefreshToken(first,owner,subject,{...config,clientId:"other-app"})).toThrow();
    expect(()=>openAppleRefreshToken(first,owner,subject,{...config,encryptionKey:Buffer.alloc(32,0x69)})).toThrow();
    const [v,iv,tag,ciphertext]=first.split(".");
    const tampered=Buffer.from(ciphertext!,"base64url");tampered[0]!^=1;
    expect(()=>openAppleRefreshToken([v,iv,tag,tampered.toString("base64url")].join("."),owner,subject,config)).toThrow();
  });
  test("capture proves provider ownership with issuer, audience, expiry, signature and linked subject", async () => {
    const {privateKey,publicKey}=await generateKeyPair("RS256");
    const jwk=await exportJWK(publicKey), keys=createLocalJWKSet({keys:[{...jwk,kid:"fixture-key"}]});
    async function makeID(ownerSubject=subject,audience=clientId,issuer="https://appleid.apple.com",expiry="10m"){
      return new SignJWT({}).setProtectedHeader({alg:"RS256",kid:"fixture-key"}).setIssuer(issuer)
        .setAudience(audience).setSubject(ownerSubject).setIssuedAt().setExpirationTime(expiry).sign(privateKey);
    }
    let appleID=await makeID();
    const providerFetch = (async (url:string,init:RequestInit) => {
      expect(url).toBe("https://appleid.apple.com/auth/token");
      expect(init.redirect).toBe("error");
      const data=init.body as URLSearchParams;
      expect(data.get("refresh_token")).toBe(token);
      expect(data.get("grant_type")).toBe("refresh_token");
      expect(data.get("client_id")).toBe(clientId);
      return Response.json({id_token:appleID});
    }) as typeof fetch;
    expect(await verifiedAppleRefreshToken(token,subject,config,providerFetch,keys)).toBe(token);
    expect(await verifiedAppleRefreshToken(token,"other-subject",config,providerFetch,keys)).toBeNull();
    appleID=await makeID(subject,"foreign-app");
    expect(await verifiedAppleRefreshToken(token,subject,config,providerFetch,keys)).toBeNull();
    appleID=await makeID(subject,clientId,"https://foreign.invalid");
    expect(await verifiedAppleRefreshToken(token,subject,config,providerFetch,keys)).toBeNull();
    appleID=await makeID(subject,clientId,"https://appleid.apple.com","0s");
    expect(await verifiedAppleRefreshToken(token,subject,config,providerFetch,keys)).toBeNull();
    expect(await verifiedAppleRefreshToken(token,subject,config,(async()=>Response.json({access_token:"unused"})) as typeof fetch,keys)).toBeNull();
    expect(await verifiedAppleRefreshToken(token,subject,config,(async()=>new Response("error",{status:401})) as typeof fetch,keys)).toBeNull();
  });
  test("revocation request is provider-only; errors never become success", async()=>{
    const fetcher=(async(url:string,init:RequestInit)=>{
      expect(url).toBe("https://appleid.apple.com/auth/revoke");
      expect(init.redirect).toBe("error");
      const body=init.body as URLSearchParams;
      expect(body.get("token")).toBe(token);
      expect(body.get("token_type_hint")).toBe("refresh_token");
      expect(body.get("client_secret")).toBe(config.clientSecret);
      return new Response(null,{status:200});
    }) as typeof fetch;
    expect(await revokeAppleRefreshToken(token,config,fetcher)).toBe(true);
    expect(await revokeAppleRefreshToken(token,config,(async()=>new Response(null,{status:400})) as typeof fetch)).toBe(false);
    expect(await revokeAppleRefreshToken(token,config,(async()=>{throw new Error("network");}) as typeof fetch)).toBe(false);
    expect(await revokeAppleRefreshToken("bad token\n",config,fetcher)).toBe(false);
  });
});
