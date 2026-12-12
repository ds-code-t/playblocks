import re,sys
# a collision is "known" when its shapes become one shape once a group around a single unit is read as that unit
def strip(sig):
    prev=None
    while prev!=sig:
        prev=sig
        sig=re.sub(r"group\[,*paren(?:,\d+)?\]\{([^{}]*(?:\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}[^{}]*)*)\}",r"\1",sig)
    return sig
for f in sys.argv[1:]:
    txt=open(f).read().split('\n'); real=[]; cur=None; shapes=[]
    def flush():
        if cur is not None and len(set(strip(x) for x in shapes))>1: real.append((cur,shapes[:]))
    for l in txt:
        if l.startswith('  "'): flush(); cur=l.strip(); shapes=[]
        elif l.startswith('     '): shapes.append(l.strip())
    flush()
    print(f, txt[0][:90], '| collisions that are not a group around one unit:', len(real))
    for t,sh in real[:6]: print('   ',t,'\n      '+'\n      '.join(sh))
