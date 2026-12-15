// Address block of call set-up packets (§5.2.1, Figure 5-4); real X.25 carries the addresses as BCD digits
// after an octet holding both their lengths
export interface X25AddressBlock {
  called: number; // called DTE address (8 bits)
  calling: number; // calling DTE address (8 bits)
}

// Facilities of call set-up packets (§7). X.25 has no hop limit, so the Call Request lists the nodes it went through
// and routing steers clear of them, like X.75's transit network identification utility does between networks
export interface X25Facilities {
  transit: number[]; // node ids, the calling DTE first
}

export interface X25Packet<Data = unknown> {
  gfi: number; // General Format Indicator (4 bits)
  lcgn: number; // Logical Channel Group Number (4 bits)
  lcn: number; // Logical Channel Number (8 bits)
  pti: number; // Packet Type Identifier (8 bits)

  address?: X25AddressBlock; // only present in Call Request packets
  facilities?: X25Facilities; // only present in Call Request packets
  data?: Data;
}
