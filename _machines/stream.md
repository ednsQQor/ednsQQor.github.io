---
title: "Stream"
date: 2026-10-16
os: Linux
difficulty: Medium
platform: HTB
tags: [clickhouse, xxe, spring-heapdump, kafka, proc-cmdline-sniffing, systemd-timer]
summary: "XXE and leaked secrets (a Spring heapdump and the Kafka config) for an SSH foothold, then root by sniffing a ClickHouse password from /proc and abusing a root systemd-timer formatter."
---

[Stream](https://app.hackthebox.com/machines/Stream?sort_by=created_at&sort_type=desc)

## Reconnaissance

First of all we will perform a connectivity check as always to see the VPN network is working correctly and we can see the machine.

![](/assets/machines/stream/pasted-image-20261012121733.webp)

We can see the host is reachable so we will start digging into the machine.

First thing we will do is perform an Nmap scan to check what ports of this machine are open.
![](/assets/machines/stream/pasted-image-20261012121905.webp)

We can see there is a total of 4 ports TCP ports opened.
Now we will check the versions of this ports to see what we are facing.

![](/assets/machines/stream/pasted-image-20261012122407.webp)

We can see no vulnerable version in the version scan.
SSH is not vulnerable to system user enumeration vulnerability.

---

## Enumeration

The port 80 we can see it's redirecting to ``http://api.htb-airport.htb/`` so we will add this host to the ``/etc/hosts``.
We will check the port 80 first.

![](/assets/machines/stream/pasted-image-20261012122809.webp)

We can see it's redirecting us to the api used in an airport.

![](/assets/machines/stream/pasted-image-20261012125057.webp)

After looking around in the web page I didn't find any interesting information so i decided to start fuzzing.
First thing i fuzzed was the subdomains and we found out a db subdomain.
We will add this subdomain to the ``/etc/hosts``.

![](/assets/machines/stream/pasted-image-20261012125323.webp)

We can see ClickHouse. This is a SQL (DBMS) managment software that is Open-Source.

![](/assets/machines/stream/pasted-image-20261012130916.webp)

To use this service we need user credentials.
As we don't have none we will go to see port 8081 to see the service is running there.

![](/assets/machines/stream/pasted-image-20261012131104.webp)

---

## Foothold: XXE and leaked secrets (Spring heapdump + Kafka config) → SSH as svc-infra

We can see this api only accepts connections via POST request method and that accepts AIDX XML for processing.
This could be a sign of XXE injection.

![](/assets/machines/stream/pasted-image-20261012131225.webp)
We sent a petition with out content to see the response and we can see it was not accepted cause the body is empty.

As I couldn't see any endpoint we will start fuzzing the api endpoint.
After a while trying different word lists i did found the following endpoints.

![](/assets/machines/stream/pasted-image-20261012131647.webp)

We will check to see what could bee in that endpoints.

![](/assets/machines/stream/pasted-image-20261012131802.webp)

We can see a heapdump was downloaded from the API.

![](/assets/machines/stream/pasted-image-20261012132105.webp)

On the file downloaded i used the command strings as it was non readable but i got a lot of content so we will try to grep to get content we are interested in.

![](/assets/machines/stream/pasted-image-20261012134245.webp)

I couldn't crack the hash (sha256 $salt) using hash cat and rockyou wordlist.

![](/assets/machines/stream/pasted-image-20261012134335.webp)

At this point i was not understanding what this file was used for so i start resaearching what could be for.
A heapdump it's a binary extraction of the memori from the JVM in a format called HPROF. The memory it's not plain text they are objects that are pointing to each other with pointers.
The HikariConfig it's a object were it has a password field but that field doesn't contain text as we mentioned erlier it poitns to another direction that points another object (string) that it's in another part of the memory.
So we will use a tool called [JDumpSpider](https://github.com/whwlsfb/JDumpSpider) that i found on github to try to extract the password.

![](/assets/machines/stream/pasted-image-20261012141439.webp)

After executing it we can see the password of the SVC_USER.

![](/assets/machines/stream/pasted-image-20261012142153.webp)

We will try to use this credentials to sign-in into Clickhouse database.

![](/assets/machines/stream/pasted-image-20261012142515.webp)

And as we can see we can execute SQL query's with this user.

If we review the service running in the port 8081 again we can see on of the required elements that is asking has the same name as one of the tables in the database.
Also we can see in this service AIDX accepts XML for processing so we could be looking at a posible XXE injection.

![](/assets/machines/stream/pasted-image-20261013132319.webp)

So using the default methods we try to inject XML code to read the file ``/etc/passwd``

![](/assets/machines/stream/pasted-image-20261013133059.webp)

And affter revieweing some of the data we can see that the XXE executed and we got the ``/etc/passwd`` file returned were we can see the users in the system.

![](/assets/machines/stream/pasted-image-20261013134147.webp)

I searched what Kafka was because i was seeing tables with that name.

![](/assets/machines/stream/pasted-image-20261014000038.webp)

We can see it's an open-source distributed event streaming platform designed for high-performance data pipelines, streaming analytics and data integration.

![](/assets/machines/stream/pasted-image-20261014000259.webp)

I procede to search what was the Kafka configuration file and i got this route ``/opt/kafka/config/server.properties``
So abusing the XXE we will try to read this file.

![](/assets/machines/stream/pasted-image-20261014000605.webp)

And now we will check if it's the config file.
This file was returning null because the directory had the version of Kafka that was running that was 2.13-4.3.1.

![](/assets/machines/stream/pasted-image-20261014012409.webp)

And we can see the last event contained the server properties.
As the file configuration was hard to read i ask claude to tell me if ther was relevant information and acctualy we have found the following data.

![](/assets/machines/stream/pasted-image-20261014012931.webp)

We found users credentials for user svc_infra that we already saw when we extracted the ``/etc/passwd`` file.
So we will try if they are reusing credentials for this user and we will try to connect via SSH.

![](/assets/machines/stream/pasted-image-20261014013600.webp)

And we can see we get a shell as the user ``svc-infra``.

---

## Privilege escalation: root via the `aidx-dlq-drainer` timer (ClickHouse password sniffing + malicious formatter)

Fist thing we did was enumerate the SUID privilege files that we got on the machine.

![](/assets/machines/stream/pasted-image-20261016120539.webp)

No interesting content on the SUID files.

![](/assets/machines/stream/pasted-image-20261016120616.webp)

Then we try to see if there is any automatic task with crontab but we can see nothing interesting on the config file.

![](/assets/machines/stream/pasted-image-20261016120705.webp)

After enumearting for a while i decided to enumerate the timers of the machine.
Here we can see there is a unit called ``aidx-dlq-drainer.timer`` that runs every 2 minutes.

![](/assets/machines/stream/pasted-image-20261016121046.webp)

We can see this service starts this python script as the user root.

![](/assets/machines/stream/pasted-image-20261016121147.webp)

We can see we don't have permission to write the file, only read it.

![](/assets/machines/stream/pasted-image-20261016121408.webp)

Reading the file we can see that for every message from the DLQ root will run ``/var/lib/clickhouse/user_files/aidx_quarantine.py``.

![](/assets/machines/stream/pasted-image-20261016121540.webp)

We can see we don't have access to the file and this is because it's owned by the user Click house default user.
From this user we don't have the password but reading more the drainer script we can see the function _record.

![](/assets/machines/stream/pasted-image-20261016121950.webp)

In this function pw() reads the /etc/partner-sync/ch.pw (Only readable from the root) and then pases the password to the --password file in the command line and then execute it as a subrpoces.
The password will be visible in the /proc/<pid>/cmdline, so we will try to catch it.


![](/assets/machines/stream/pasted-image-20261016122952.webp)

We use the library os to list /proc and read files, and the re library to search with regular expressions.
The important detail is how /proc/<pid>/cmdline stores a process’s arguments: they are separated by null bytes (\x00), not by spaces. So a command like clickhouse-client --user default --password SECRET -q ... is stored on disk as:
clickhouse-client\x00--user\x00default\x00--password\x00SECRET\x00-q\x00...
Our regular expression looks for the literal --password, followed by a null byte, and then captures every byte up to the next null byte, ([^\x00]+). That captured group is the password itself. This is why the pattern uses the b (bytes) prefix and the explicit \x00 separators.
Then we loop forever, listing /proc on each pass. /proc contains one directory per running process, named after its PID, plus unrelated entries like /proc/cpuinfo. The isdigit() check keeps only the process directories (the numeric ones) and skips everything else.

We read the process’s command line in raw bytes (`rb`). This is wrapped in a `try` because processes are created and destroyed constantly, if a process dies in the instant we try to read it, the read fails, and the `except: pass` at the end simply ignores it and moves on without breaking the loop.
A quick filter: we only care about processes that are a `clickhouse-client` **and** carry `--password`. This avoids running the regex against every process on the system and keeps the loop fast, speed matters here (see below).
If the pattern matches, `m.group(1)` is the captured password (as bytes); `.decode()` turns it into text. We write it to `/tmp/.chpw` so we don’t lose it, print it, and call `os._exit(0)` to kill this sniffer immediately, its job is done.

```python3
#!/usr/bin/env python3

import os, re

pat = re.compile(rb'--password\x00([^\x00]+)')


while True:

    for pid in os.listdir('/proc'):
        if not pid.isdigit(): continue
        try:
            d = open (f'/proc/{pid}/cmdline', 'rb').read()
            if b'clickhouse-client' in d and b'--password' in d:
                m = pat.search(d)
                if m:
                    open('/tmp/.chpw', 'w').write(m.group(1).decode())
                    print('[+] PASSWORD: ', m.group(1).decode())
                    os.exit(0)
        except: pass
````

![](/assets/machines/stream/pasted-image-20261016124111.webp)

We will run 5 of the sniffer to get mor chances of obtaining the password.

![](/assets/machines/stream/pasted-image-20261016124305.webp)

Then we will send the DLQ message and wait for the .chpw file to be created in the tmp file.

![](/assets/machines/stream/pasted-image-20261016124504.webp)

And we can see we get the password after a minute waiting for the snifers.

![](/assets/machines/stream/pasted-image-20261016125540.webp)

Then we will write the malicious formater.
This is the payload that **root** will execute. Remember from `dlq_drainer.py` that for every DLQ message, root runs `python3 /var/lib/clickhouse/user_files/aidx_quarantine.py` and feeds it the raw message on stdin, expecting back a tab-separated line. So our script has to do two things: run our privileged action, and still return the output the drainer expects so nothing looks broken.
`sys` to read stdin, `os` to run a shell command.
Reads the raw DLQ message from stdin (in bytes). We don’t actually need its content, we read it just so the process behaves like the real formatter and doesn’t hang waiting on stdin.
This is the actual exploit, and it runs **as root** because the drainer runs as root. It:
1. Copies `/bin/bash` to `/tmp/rootshell`, the copy is **owned by root** (the user running it).
2. `chmod 4777` sets the **SUID bit** (`4`) plus rwx for everyone. The SUID bit means: _when any user executes this binary, it runs with the privileges of its owner_, root. So we now have a root-owned bash with SUID that any user can run.

```python3
import sys, os

raw = sys.stdin.buffer.read()

os.system('cp /bin/bash /tmp/rootshell && chmod 4777 /tmp/rootshell')
```

![](/assets/machines/stream/pasted-image-20261016125844.webp)

Then with Claude help i wrote the query's so that the script uses ``p.py`` as the formater.

![](/assets/machines/stream/pasted-image-20261016130128.webp)

We check and we can see here the formater is correct and returns our python script.

![](/assets/machines/stream/pasted-image-20261016130250.webp)

We launch again the DLQ message so the quarantine script reads the DLQ message.

![](/assets/machines/stream/pasted-image-20261016130420.webp)

And as we can see we got the root shell.

![](/assets/machines/stream/pasted-image-20261016130515.webp)

We execute the shell with the privilage flag and boom

Machine pwnd.

![](/assets/machines/stream/pasted-image-20261016130554.webp)

We get both of the flags.

![](/assets/machines/stream/pasted-image-20261016130624.webp)

---

## Reflection

- Used an XXE in the AIDX XML API to read local files (`/etc/passwd`, the Kafka `server.properties`) and pull configuration secrets off the box.
- Extracted a DB password from a Spring Boot heapdump (HPROF) with JDumpSpider, the `HikariConfig` password lives as a referenced object in the JVM memory dump, not as plaintext.
- Sniffed a ClickHouse password out of `/proc/<pid>/cmdline` (null-byte separated args) while a root timer briefly ran the client, then abused the `aidx-dlq-drainer` formatter it executes as root to drop a SUID-root bash.
