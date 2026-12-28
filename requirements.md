Course project variant 6 checklist:

Model:
[x]: TypeScript simulation core, shared by the web UI and the Node CLI
[x]: seeded PRNG with independent streams per purpose (topology, traffic, errors), no Math.random; reproducible within one code version only (records keep generated model + traffic, not just the seed)
[]: model/scenario types defined once, shared by core, UI and JSON validation
[x]: Types of nodes: router, workstation
[x]: workstations attached to every k-th router, k in {2, 3, 4}; workstations are the message endpoints
[x]: workstation-router links have their own params (ground type, weight, bandwidth, p_bit)
[x]: Types of connections: ground, satellite (satellite = higher latency + error probability, used between regional networks)
[x]: nodes can be connected into regional networks
[x]: routing algo is the same for all networks
[x]: connections between nodes have a weight, that has to be configured during model creation
[x]: weight = abstract cost of a link, higher = worse: it is the routing cost (input for Dijkstra etc.) and means a slower and longer link: lower bandwidth and higher propagation delay
[x]: weight must be monotonic with latency for a reference packet size, among links of the same type (ground/satellite): smaller weight => smaller latency
[x]: per-link attributes: type (ground/satellite), duplex | half-duplex, weight, p_bit (per-bit error probability)
[x]: weight generation policy: constant from set
[x]: messages can be of varying length
[x]: buffers are per router interface (output queue per outgoing line, needed for a*queue_len); size configurable per interface, so the two ends of a link can differ
[x]: buffer size generation policy: constant from set
[x]: buffer overflow: packet dropped, counted as lost

Topology generator:
[x]: random generation with configurable policies (weights, buffers, half-duplex share, p_bit)
[x]: variant 6 preset: 3 regional networks x >= 9 routers, average degree 3.5
[x]: weights from set {3, 5, 7, 8, 11, 12, 15, 18, 21, 25}
[x]: links between regional networks are satellite links
[x]: generated graph must be connected

Time & traffic model (all params configurable in UI + scenario config, with defaults; values saved in the simulation record):
[x]: per-hop delay: t_hop = (header + payload)/bandwidth + propagation + queueing + processing
[x]: half-duplex links: one direction at a time, other side waits in queue
[x]: bandwidth and propagation derived from weight to keep weight monotonic with latency: bandwidth = K/weight; length = 100 km (ground) or 1000 km (satellite) per unit of weight, propagation = length / signal speed (200 km/ms in optical fiber, 300 km/ms over satellite)
[x]: packet formats (bytes), IP mode: IPv4 + TCP/UDP headers, TCP ACK
[]: packet formats (bytes), X.25 mode: data packet header, RR/RNR, Call Request/Accepted (addresses, facilities), LAPB frame overhead
[]: payload size sweep 64 B .. 4 KB (powers of two in X.25 mode)
[x]: control packets (ACK, VC setup/confirm...) occupy links and queues like data packets
[x]: error model: per-bit error prob -> P_packet = 1 - (1 - p_bit)^bits
[]: acknowledgements follow the transmission mode: end-to-end in TCP; hop-by-hop in X.25 (LAPB on every line, plus the packet layer's per-circuit window)
[x]: retransmission timeout: fixed value, configurable (UI + scenario config) so it can be swept
[x]: processing delay per node (constant)

Transmission modes:
[x]: virtual circuit: setup (request/confirm) -> data over fixed path; a virtual call is set up on first use and never cleared once it is open
[x]: VC state: per-node circuit table (incoming line, LCN) -> (outgoing line, LCN); logical channel numbers are local to each line and rewritten at every hop; entries created on call setup
[x]: VC setup request is routed by the local adaptive rule (see Routing); the path it takes is then fixed for the circuit
[]: (required, blocks "conservation" in Validation) VC call clearing: a call that can't be set up (no route, loop, buffer overflow) is cleared back along its path with Clear Request/Confirmation, freeing the circuit entries; each node on the way back tries its next best neighbor first; if none is left, the caller drops the data it held for the call, counted as lost
[x]: datagram: each packet routed independently, may arrive out of order
[x]: message fragmentation into packets of configurable size (packet size independent of message size)
[x]: reassembly at destination (incl. out-of-order arrival in datagram mode)
[]: UDP mode: a message layer above UDP splits messages into datagrams that fit one packet (header: message id, chunk index, chunk count) and reassembles them at the destination in any order; no IP fragmentation

Routing (local adaptive, as defined in lecture 12, slide 23: the node chooses routes on its own, without information from other nodes; route tables are loaded centrally in advance; a packet goes along the shortest path, taking the shortest output queue into account):
[x]: nodes never exchange routing info at runtime; forwarding uses only the node's own table and its own output queues
[x]: packets carry IPv4's fields only (source, destination, identification, TTL, total length, protocol); per-packet path cost and hop count are derived from the event trace
[x]: route tables computed centrally before the run from the topology: per node, destination -> per outgoing line shortest-path cost (Dijkstra, by weight) and hop count (BFS, by hops) when leaving via that line (gives both Task 2 tables: by weight and by hops)
[x]: table destinations include every workstation (Task 2 tables are routes to workstations)
[x]: forwarding: pick the outgoing line minimizing table_cost_via_line + a*queue_len (a configurable, in cost units per queued packet; a = 0 => fixed shortest path)
[x]: loop protection: TTL + don't send back on the incoming line
[]: metric: route oscillation (the lecture's "автоколивання"): packets that revisit a node, and how often a node's chosen line for a destination flips

Simulation:
[x]: Discrete Event Simulation DES 
[x]: simulate communication between nodes
[x]: simulate routing with local adaptive routing (static shortest-path tables + output queue length, see Routing section)
[x]: traffic: random traffic generator: arrival process (e.g. Poisson with rate lambda), message size distribution, src/dst selection (e.g. uniform over workstation pairs)
[x]: traffic: manual "send N bytes from workstation A to B" (UI + scenario events)
[x]: enable/disable selected nodes and links (PDF §2.2)
[x]: produces a simulation record that can be deterministically replayed/rerun
[]: record = config + seed + event trace (packet hops, queue changes); same trace feeds UI playback and Python plots
[x]: trace verbosity: full (UI, playback) | metrics only (CLI sweeps, large runs)
[]: (Task 5, bonus) sweep mean request intensity of end nodes to find the max intensity at which waiting time stays <= T
    - waiting time = message request -> transmission start at source (T configurable)

Metrics:
[x]: control vs data packets: counts and bytes (per run)
[x]: delivery time per message
[x]: delay between the most distant workstations: the pair with the highest shortest-route cost (Dijkstra, by weight)
[x]: lost / retransmitted packets, failed messages
[]: link utilisation and queue lengths over time (also feeds heatmap)

Validation:
[x]: single link: measured delay == t_hop formula
[]: single link under Poisson load: waiting time matches M/M/1 theory
[]: conservation: sent == delivered + lost + in flight, in both modes (blocked by "VC call clearing" in Transmission modes)
[x]: with a = 0 on an idle network, every packet follows the Dijkstra shortest path from its table

Model & scenario files:
[]: model (topology + params) stored as JSON; UI loads/saves it (round-trip)
[x]: scenario (topology spec + seed + traffic + sim params) stored as JSON
[x]: Ability to define and run simulation scenarios
[]: Ability to record and save logs (simulation record, see Simulation)

Tooling:
[x] Python scripts to plot the modeling data
[x] Python scripts for experiment sweeps (generate scenario JSONs, run CLI, collect results)
[x] Command line tool to run scenario files

Visualization:
[x]: Web app (React.js)
[x]: Visible connections between nodes with indications of packets traveling through them
[]: Connection heatmap: green-to-red gradient by link utilisation / queue fill
[x]: Ability to setup, run the simulation and see the result
[x]: mouse editing: add, delete, select, drag nodes and links
[x]: hover/select info: route table, link weight, buffer load
[x]: route tables view for every node (by weight and by hops)
[]: step-by-step forwarding (watch each node's line choice: table cost + queue term, per packet)
[]: step-by-step view of the reference Dijkstra run

Nice to have:
[]: nodes have IPv4 addresses as labels only (no aggregation/subnetting logic)
[]: Satellites as nodes, located in orbits over the planet
[]: Uplink node type: ground station that connects to satellites over the air
[]: Satellites can be connected to other satellites over the air
[]: Spherical Earth
[]: Over the air connection is based on line of sight (ignoring terrain, just the sphere intersect test)
[]: Simulate satellites moving around the planet
[]: Rotatable globe
[]: Visible ground stations on the globe
[]: Visible satellites in the near space
[]: Random failures: generator schedules enable/disable events (e.g. MTBF/MTTR distributions) on top of manual toggling
[x]: Rewind (low priority): UI loads the recorded event trace and scrubs through it (trace playback, no re-running the engine)
[]: Branching: rewind to t, change something (e.g. toggle a link), continue — via deterministic re-simulation from t=0 (seed + event log)
[]: Web UI runs the simulation in a Web Worker, so long runs don't block the page
[]: Progress indicator for long runs: sim time reached, events processed, ETA (engine emits periodic status line)
[]: Adaptive retransmission timeout (RFC 6298): RTT estimation (SRTT/RTTVAR, Karn's rule) + exponential backoff; needs the current time passed to the transport
[]: Retry limit, after which the message is counted as failed
[]: Enable/disable nodes and links during a run (UI or scheduled scenario events); a disabled element drops its buffered packets (counted as lost)
[]: Table reload: on a topology change during a run, the central manager recomputes the tables and loads them into the nodes after a configurable delay; until then nodes forward with stale tables, and packets lost that way are counted (the lecture's "loss during table changes")
[]: VC broken by a node/link disabled during a run: circuit torn down, source re-runs setup (re-setup counted as control traffic)
