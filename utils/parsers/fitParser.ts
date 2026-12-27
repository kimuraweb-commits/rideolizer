import { TrackPoint } from '../../types';

/**
 * A robust FIT file parser handling Normal and Compressed headers.
 */
export const parseFitFile = async (buffer: ArrayBuffer): Promise<TrackPoint[]> => {
    const view = new DataView(buffer);
    
    // 1. Check Header
    if (view.byteLength < 12) throw new Error("File too short");
    const headerSize = view.getUint8(0);
    if (view.byteLength < headerSize) throw new Error("File too short for header");
    
    const fileType = String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11));
    if (fileType !== '.FIT') throw new Error("Invalid file signature (.FIT expected)");
    
    const dataSize = view.getUint32(4, true);
    let offset = headerSize;
    const end = headerSize + dataSize;
    
    // Parsing State
    const definitions: Record<number, { globalMsgNum: number, fields: any[], littleEndian: boolean, msgSize: number }> = {};
    const records: any[] = [];
    let lastTimestamp = 0;
    
    // Yield mechanism to prevent UI blocking
    let lastYieldOffset = offset;
    const YIELD_INTERVAL = 10000; // Yield every 10KB processed
    
    // Helper to read values safely
    const readValue = (v: DataView, off: number, size: number, le: boolean, baseType: number): number | null => {
        if (off + size > v.byteLength) return null;
        try {
            if (size === 1) {
                const val = v.getUint8(off);
                if (val === 0xFF) return null; // Invalid
                // sint8 (1) vs uint8 (2) vs enum (0)
                return (baseType === 1) ? v.getInt8(off) : val; 
            }
            if (size === 2) {
                const val = v.getUint16(off, le);
                if (val === 0xFFFF) return null;
                // sint16 (131/0x83) vs uint16 (132/0x84)
                return (baseType === 131) ? v.getInt16(off, le) : val;
            }
            if (size === 4) {
                const val = v.getUint32(off, le);
                if (val === 0xFFFFFFFF) return null;
                // sint32 (133/0x85) vs uint32 (134/0x86) vs float32 (136/0x88)
                if (baseType === 133) return v.getInt32(off, le);
                if (baseType === 136) return v.getFloat32(off, le);
                return val;
            }
            if (size === 8) {
                // float64 (137/0x89)
                 if (baseType === 137) {
                    return v.getFloat64(off, le);
                 }
                 // Ignore uint64 for now as JS numbers lose precision above 2^53
                 return null;
            }
        } catch (e) { return null; }
        return null;
    };

    while (offset < end) {
        // Yield periodically to keep UI responsive
        if (offset - lastYieldOffset >= YIELD_INTERVAL) {
            await new Promise(resolve => setTimeout(resolve, 0));
            lastYieldOffset = offset;
        }
        
        // Safe check for header read
        if (offset + 1 > view.byteLength) break;
        
        const header = view.getUint8(offset++);
        const isCompressed = (header & 0x80) === 0x80;
        
        // Determine Local Message Type
        let localMsgType = 0;
        if (isCompressed) {
            localMsgType = (header >> 5) & 0x03;
        } else {
            localMsgType = header & 0x0F;
        }

        if (isCompressed) {
            // --- Compressed Timestamp Message ---
            // Contains a time offset (0-31) relative to the last timestamp
            const timeOffset = header & 0x1F;
            let timestamp = (lastTimestamp & 0xFFFFFFE0) + timeOffset;
            if (timestamp < lastTimestamp) {
                timestamp += 0x20;
            }
            lastTimestamp = timestamp;

            const def = definitions[localMsgType];
            if (!def) {
                // Without definition, we cannot parse this message
                // Try to find the next valid header by scanning forward
                console.warn(`Missing definition for compressed message type ${localMsgType} at offset ${offset} - attempting recovery`);
                // Try to skip to next potential header (look for valid header byte)
                let foundNext = false;
                for (let scanOffset = offset; scanOffset < Math.min(offset + 100, end); scanOffset++) {
                    if (scanOffset + 1 > view.byteLength) break;
                    const testHeader = view.getUint8(scanOffset);
                    // Check if this looks like a valid header (not 0xFF, has valid local message type)
                    if ((testHeader & 0x0F) < 16 || ((testHeader & 0x80) === 0x80 && ((testHeader >> 5) & 0x03) < 4)) {
                        offset = scanOffset;
                        foundNext = true;
                        break;
                    }
                }
                if (!foundNext) {
                    // If we can't find next header, just break
                    break;
                }
                continue;
            }
            
            if (offset + def.msgSize > end) break;
            
            // Only process Record messages (Global ID 20)
            if (def.globalMsgNum === 20) {
                const record: any = { timestamp: lastTimestamp };
                let currentOffset = offset;
                for (const field of def.fields) {
                   const val = readValue(view, currentOffset, field.size, def.littleEndian, field.baseType);
                   if (val !== null) {
                       if (field.defNum === 7) record.power = val;
                       else if (field.defNum === 3) record.heartRate = val;
                       else if (field.defNum === 5) record.cadence = val;
                       else if (field.defNum === 2) record.altitude = val;
                       else if (field.defNum === 78) record.altitude = val; // enhanced_altitude
                   }
                   currentOffset += field.size;
                }
                records.push(record);
            } else {
                // If it's compressed but not a Record, we still need to skip the data
            }
            offset += def.msgSize;

        } else if ((header & 0x40) === 0x40) {
            // --- Definition Message ---
            if (offset + 5 > end) break;
            
            offset++; // Reserved
            const arch = view.getUint8(offset++);
            const littleEndian = arch === 0;
            const globalMsgNum = view.getUint16(offset, littleEndian); offset += 2;
            const numFields = view.getUint8(offset++);
            
            const fields = [];
            let msgSize = 0;
            
            for (let i = 0; i < numFields; i++) {
                const fieldDefNum = view.getUint8(offset++);
                const size = view.getUint8(offset++);
                const baseType = view.getUint8(offset++);
                fields.push({ defNum: fieldDefNum, size, baseType });
                msgSize += size;
            }
            
            // Handle Developer Fields if present
            if ((header & 0x20) === 0x20) {
                const numDevFields = view.getUint8(offset++);
                for (let i = 0; i < numDevFields; i++) {
                    // Dev fields: FieldNum(1), Size(1), DevDataIdx(1)
                    offset++; // fieldNum
                    const size = view.getUint8(offset++);
                    offset++; // devDataIdx
                    msgSize += size;
                }
            }
            
            definitions[localMsgType] = { globalMsgNum, fields, littleEndian, msgSize };

        } else {
            // --- Normal Data Message ---
            const def = definitions[localMsgType];
            if (!def) {
                console.warn(`Missing definition for message type ${localMsgType} at offset ${offset}`);
                break;
            }

            if (offset + def.msgSize > end) break;

            // Important: We must scan for Timestamp (253) in ANY message to keep the clock synced
            // for subsequent compressed messages.
            
            let record: any = null;
            if (def.globalMsgNum === 20) {
                record = {};
            }

            let currentOffset = offset;
            
            for (const field of def.fields) {
               // Optimization: read interesting fields + timestamp
               const isTimestamp = field.defNum === 253;
               const isData = (field.defNum === 7 || field.defNum === 3 || field.defNum === 5 || field.defNum === 2 || field.defNum === 78);
               
               if (isTimestamp || (record && isData)) {
                   const val = readValue(view, currentOffset, field.size, def.littleEndian, field.baseType);
                   if (val !== null) {
                       if (isTimestamp) {
                           lastTimestamp = val; // Sync global timer
                           if (record) record.timestamp = val;
                       } else if (record) {
                           if (field.defNum === 7) record.power = val;
                           else if (field.defNum === 3) record.heartRate = val;
                           else if (field.defNum === 5) record.cadence = val;
                           else if (field.defNum === 2) record.altitude = val;
                           else if (field.defNum === 78) record.altitude = val;
                       }
                   }
               }
               currentOffset += field.size;
            }
            
            if (record) {
                // If record didn't have a timestamp field, use the last known one
                if (!record.timestamp && lastTimestamp) {
                    record.timestamp = lastTimestamp;
                }
                if (record.timestamp) {
                    records.push(record);
                }
            }
            
            offset += def.msgSize;
        }
    }

    if (records.length === 0) {
        console.warn('No records found in FIT file');
        return [];
    }

    // Sort by timestamp if available
    const recordsWithTimestamp = records.filter(r => r.timestamp !== undefined);
    if (recordsWithTimestamp.length > 0) {
        recordsWithTimestamp.sort((a, b) => a.timestamp - b.timestamp);
        const startTime = recordsWithTimestamp[0].timestamp;
        
        // Convert to TrackPoint format with normalized time
        const trackPoints: TrackPoint[] = recordsWithTimestamp.map((rec) => ({
            time: rec.timestamp - startTime,
            power: rec.power || 0,
            heartRate: rec.heartRate || 0,
            cadence: rec.cadence || 0,
            altitude: rec.altitude
        }));
        
        return trackPoints;
    } else {
        // Fallback: use index as time if no timestamps
        const trackPoints: TrackPoint[] = records.map((rec, idx) => ({
            time: idx,
            power: rec.power || 0,
            heartRate: rec.heartRate || 0,
            cadence: rec.cadence || 0,
            altitude: rec.altitude
        }));
        
        return trackPoints;
    }
};
