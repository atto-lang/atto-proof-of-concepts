# Distributed Bank recovery experiment

Run a sender and two receiver processes on one Linux host. Use Node 24.24
and sibling checkouts of atto-source.js, atto-platform-conformance and the
backend under test. From this directory run the following commands.

```sh
export ATTO_BANK_VECTORS="$PWD/../../atto-platform-conformance/fixtures/actors/persistence/bank-recovery-v1.json"
testfile=../../atto-source.js/tests/durable-bank-crash.test.mjs
node --test "$testfile"
NODE_INCLUDE=/usr/include/node ATTO_BANK_LLVM_BUILD="$PWD/../../atto-source.llvm/tests/bank/build.sh" node --test "$testfile"
ATTO_BANK_ADAPTER="$PWD/../../atto-source.java/tests/bank-guest.mjs" node --test "$testfile"
```

LLVM requires a C++17 compiler, Clang with opaque pointers, a C compiler
and Node headers. Java requires the repo's compiled target/classes and
matching JDK. The Cranelift adapter is tracked separately in atto-source.cranelift #1134.
Run each command independently. An unavailable toolchain provides no result.

## Mixed guest execution

Run this block in Bash from the same directory. Set NODE_INCLUDE to the
directory containing node_api.h. The Java checkout must have compiled
classes under target/classes. Each direction runs four recovery cases.
Missing tools and unknown endpoint names must fail the run.

```sh
(
  set -euo pipefail
  unset ATTO_BANK_LLVM_BUILD
  export ATTO_BANK_VECTORS="$PWD/../../atto-platform-conformance/fixtures/actors/persistence/bank-recovery-v1.json"
  export ATTO_BANK_ADAPTER="$PWD/../../atto-source.js/tests/fixtures/durable-bank-mixed.mjs"
  export ATTO_BANK_NATIVE_BUILD="$PWD/../../atto-source.llvm/tests/bank/build.sh"
  export ATTO_BANK_JVM_ADAPTER="$PWD/../../atto-source.java/tests/bank-guest.mjs"
  : "${NODE_INCLUDE:?set the directory containing node_api.h}"
  export NODE_INCLUDE
  for sender in js jvm llvm; do
    for receiver in js jvm llvm; do
      if [[ "$sender" == "$receiver" ]]; then continue; fi
      echo "$sender -> $receiver"
      ATTO_BANK_SENDER="$sender" ATTO_BANK_RECEIVER="$receiver" \
        node --test ../../atto-source.js/tests/durable-bank-crash.test.mjs
    done
  done
)
```

The sender runs the count guest and each receiver runs the balance guest.
The workload tests interoperation through a common Node host. It does not
exercise a native cross-language actor transport.

## Reading the experiment

The test compiles two restricted Atto Counter programs. The sender allocates
operation IDs and the receiver computes credits. A Node adapter owns loopback
TCP and commits debit, credit and receipt in SQLite. The two balances sum to
1000. After a lost reply to a 70-unit transfer, inspect the reopened database
before resending. A committed request already has a receipt. A rolled-back
request has none. Both paths must end with the same original result.

This workload only permits positive transfers in one direction. At most 1000
successful commands fit. A single trusted sender lives through the test.
No production network, sender restart, cross-shard transaction, real partition,
distributed storage replication or general guest scheduler is covered.
