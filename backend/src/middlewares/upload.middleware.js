import multer from "multer";

const storage = multer.memoryStorage()

const upload = multer({
    storage,
    limits:{
        fileSize: 5 * 1024 * 1024,
        files: 5,
        fieldSize: 64 * 1024,
        fieldCount: 10,
        parts: 16,
    },
    fileFilter(_req, file, callback) {
        const allowed = ["application/pdf", "image/jpeg", "image/png"];
        if (!allowed.includes(file.mimetype)) {
            const error = new Error("Only PDF, JPG and PNG documents are accepted");
            error.status = 400;
            return callback(error);
        }
        return callback(null, true);
    },
})
export default upload