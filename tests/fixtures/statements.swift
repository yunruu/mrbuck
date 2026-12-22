// Run from the repository root with swift tests/fixtures/statements.swift on macOS.
import AppKit
import CoreGraphics

for name in ["text", "protected", "scan"] {
    var bounds = CGRect(x: 0, y: 0, width: 612, height: 792)
    let target = URL(fileURLWithPath:"tests/fixtures/\(name).pdf")
    let settings: [String:Any] = name == "protected" ? [
        kCGPDFContextUserPassword as String: "Synthetic-Private-407",
        kCGPDFContextOwnerPassword as String: "Synthetic-Owner-509"
    ] : [:]
    let ctx = CGContext(target as CFURL, mediaBox: &bounds, settings as CFDictionary)!
    ctx.beginPDFPage(nil)
    if name == "scan" {
        let image = NSImage(size:NSSize(width:120,height:90),flipped:false) { rect in
            NSColor.gray.setFill()
            rect.fill()
            NSString(string:"Scan").draw(at:.zero, withAttributes:nil)
            return true
        }
        let bitmap = NSBitmapImageRep(data:image.tiffRepresentation!)!
        ctx.draw(bitmap.cgImage!,in:bounds)
    } else {
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(cgContext:ctx,flipped:false)
        let lines = ["OCBC","Posting Date | Transaction Description | Amount | Currency",
                     "15/01/2026 | PDF_PRIVATE_726 | 80.02 | SGD","TOTAL | 80.02 | 0"]
        for (i,line) in lines.enumerated() {
            NSString(string:line).draw(at:CGPoint(x:30,y:700-i*24),withAttributes:[
                .font:NSFont.monospacedSystemFont(ofSize:11,weight:.regular)])
        }
        NSGraphicsContext.restoreGraphicsState()
    }
    ctx.endPDFPage()
    ctx.closePDF()
}
