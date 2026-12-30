import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';

// Execute the actual Runway callback expressions against synthetic actors and
// mock transport, including races that a real account must never reproduce.
const source = ts.createSourceFile('DesignViewModalContent.tsx',
  readFileSync('src/components/designs/DesignViewModalContent.tsx', 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function initializer(name: string) {
  let found: string | undefined;
  function visit(node: ts.Node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === name && node.initializer) {
      found = node.initializer.getText(source);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  if (!found) throw new Error(`Missing actual callback ${name}`);
  return found;
}

function fixture(actor = 'actor-a', renderedAttemptScope = 'context-a', composerScope = `rendered-${renderedAttemptScope}`, freshText = 'Synthetic question') {
  let scope = 1, identity = `${actor}:sid:0:User`;
  const calls = {
    resolve: vi.fn(), send: vi.fn(), navigate: vi.fn(), setOpen: vi.fn(),
    setAuthOpen: vi.fn(), setText: vi.fn(), setBusy: vi.fn(), setRouteBusy: vi.fn(),
    toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() },
  };
  const bindings = {
    open: true, isAuth: true, currentUserId: actor, brandId: 'brand-fixture',
    canMessageBrand: true, messageOpen: true, messageText: freshText,
    messageIdentity: identity, messageAuthScope: scope,
    messageAttemptScope: renderedAttemptScope,
    messageScope: `rendered-${renderedAttemptScope}`, messageComposerScope: composerScope,
    latestMessageScope: { current: `rendered-${renderedAttemptScope}` },
    getApiSecurityIdentity: () => identity, getApiSessionScope: () => scope,
    messageRouteGeneration: { current: 0 }, messageRouteInFlight: { current: false },
    messageSendInFlight: { current: false }, messageAttempt: { current: null as null | {scope:string;body:string;payload:Record<string,unknown>} },
    setMessageOpen: calls.setOpen, setMessageAuthOpen: calls.setAuthOpen,
    setMessageText: calls.setText, setMessageBusy: calls.setBusy, setMessageRouteBusy: calls.setRouteBusy,
    messagingApi: { sendBrandMessage: calls.send },
    resolveExistingBrandConversation: calls.resolve, navigate: calls.navigate, toast: calls.toast,
    item: {designId:'synthetic-design',collectionTitle:'Synthetic title',media:{fileId:'synthetic-file',url:'https://fixture.invalid/image'}},
  };
  const names = ['isCurrentMessageScope', 'currentActor', 'messageSession', 'handleOpenBrandMessage', 'handleSendBrandMessage'];
  const code = names.map(name => `export const ${name} = ${initializer(name)};`).join('\n');
  const js = ts.transpileModule(code, {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  const output: Record<string, () => Promise<void>> = {};
  new Function('exports', ...Object.keys(bindings), js)(output, ...Object.values(bindings));
  const switchActor = () => { scope = 2; identity = 'actor-b:sid:0:User'; };
  return { calls, bindings, switchActor, openMessage: output.handleOpenBrandMessage, send: output.handleSendBrandMessage };
}

describe('Runway brand message attempt scope', () => {
  it('new render before passive cleanup cannot reuse an old actor or design payload/key', async () => {
    const old = fixture();
    old.calls.send.mockRejectedValue(new Error('uncertain first attempt'));
    await old.send();
    const prior = old.bindings.messageAttempt.current!;
    expect(prior.scope).toBe('context-a');
    for (const [actor, context] of [['actor-b','context-b'], ['actor-a','different-design']]) {
      // React has rendered the new actor/context, but the reset effect's state
      // commit has not occurred: old text/open and their scope still exist.
      const stale=fixture(actor,context,'rendered-context-a');
      stale.bindings.messageAttempt.current=prior;
      await stale.openMessage(); await stale.send();
      expect(stale.calls.resolve).not.toHaveBeenCalled();
      expect(stale.calls.send).not.toHaveBeenCalled();
      expect(stale.calls.navigate).not.toHaveBeenCalled();
      // After reset and an explicit newly typed message, normal intent works.
      const next=fixture(actor,context,`rendered-${context}`,'Fresh synthetic question');
      next.calls.send.mockResolvedValue({});
      await next.send();
      expect(next.calls.send).toHaveBeenCalledOnce();
      expect(next.calls.send.mock.calls[0][1].bodyText).toBe('Fresh synthetic question');
      expect(next.calls.send.mock.calls[0][1].clientMessageId).not.toBe(prior.payload.clientMessageId);
      expect(next.bindings.messageAttempt.current).toBeNull();
    }
    expect(old.calls.toast.error).toHaveBeenCalledWith(expect.stringContaining('If you leave and return, check your inbox'));
  });

  it('uncertain retries are exact in this mounted context; remount starts no implicit retry', async () => {
    const f=fixture();
    f.calls.send.mockRejectedValueOnce(new Error('uncertain first')).mockResolvedValueOnce({});
    await f.send();
    const prior=f.calls.send.mock.calls[0];
    await f.send();
    expect(f.calls.send.mock.calls[1]).toEqual(prior);
    const remount=fixture();
    expect(remount.calls.send).not.toHaveBeenCalled();
    expect(remount.bindings.messageAttempt.current).toBeNull();
    expect(f.calls.toast.error).toHaveBeenCalledWith(expect.stringContaining('If you leave and return, check your inbox'));
  });

  it('old rendered controls cannot resolve or send as the next actor', async () => {
    const f = fixture(); f.switchActor();
    await f.openMessage(); await f.send();
    expect(f.calls.resolve).not.toHaveBeenCalled();
    expect(f.calls.send).not.toHaveBeenCalled();
    expect(f.calls.navigate).not.toHaveBeenCalled();
  });

  it.each(['success','failure'])('late old send %s cannot update the new actor UI, and duplicate press sends once', async outcome => {
    const f = fixture();
    let resolve!: (value: unknown) => void, reject!: (error: unknown) => void;
    f.calls.send.mockReturnValue(new Promise((yes,no)=>{resolve=yes;reject=no;}));
    const pending=f.send();
    await f.send(); // second tap while first is active
    expect(f.calls.send).toHaveBeenCalledOnce();
    expect(f.calls.send).toHaveBeenCalledWith('brand-fixture',
      expect.objectContaining({bodyText:'Synthetic question',clientMessageId:expect.any(String)}),
      {_authScope:1,_securityIdentity:'actor-a:sid:0:User'});
    f.switchActor();
    if(outcome==='success') resolve({}); else reject(new Error('old actor failure'));
    await pending;
    expect(f.calls.setText).not.toHaveBeenCalled();
    expect(f.calls.setOpen).not.toHaveBeenCalled();
    expect(f.calls.toast.success).not.toHaveBeenCalled();
    expect(f.calls.toast.error).not.toHaveBeenCalled();
    expect(f.calls.setBusy.mock.calls).toEqual([[true]]);
    await f.send();
    expect(f.calls.send).toHaveBeenCalledOnce();
  });

  it('late conversation resolution from the previous actor cannot navigate or open a composer', async () => {
    const f = fixture();
    // Existing open composer is toggled locally, so simulate the initial
    // rendered closed state for this actual route callback.
    const actual = initializer('handleOpenBrandMessage');
    const names = ['isCurrentMessageScope','currentActor','messageSession'];
    const code = names.map(name=>`const ${name}=${initializer(name)};`).join('\n')+`\nexport const action=${actual};`;
    const js=ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
    const bindings={...f.bindings,messageOpen:false};
    const output: {action?:()=>Promise<void>}={};
    new Function('exports',...Object.keys(bindings),js)(output,...Object.values(bindings));
    let finish!: (value:string)=>void;
    f.calls.resolve.mockReturnValue(new Promise<string>(resolve=>{finish=resolve;}));
    const pending=output.action!();
    expect(f.calls.resolve).toHaveBeenCalledWith('brand-fixture',{_authScope:1,_securityIdentity:'actor-a:sid:0:User'});
    f.switchActor(); finish('old-thread'); await pending;
    expect(f.calls.navigate).not.toHaveBeenCalled();
    expect(f.calls.setOpen).not.toHaveBeenCalled();
    expect(f.calls.toast.error).not.toHaveBeenCalled();
  });
});
