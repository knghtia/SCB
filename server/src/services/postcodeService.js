const admin = require('../config/firebaseAdmin');

class PostcodeService {
    constructor() {
        this.db = admin.firestore();
        this.postcodesCollection = this.db.collection('postcodes');
    }

    /**
     * Search postcodes by text (postcode, suburb, city)
     * @param {string} searchTerm - The search term
     * @param {number} limit - Maximum number of results
     * @returns {Promise<Array>} Array of postcode objects
     */
    async searchPostcodes(searchTerm, limit = 10) {
        if (!searchTerm || searchTerm.length < 2) return [];

        const searchLower = searchTerm.toLowerCase();
        const limitCount = parseInt(limit) || 10;
        
        try {
            // Search by postcode (exact match or starts with)
            const postcodeQuery = this.postcodesCollection
                .where('postcode', '>=', searchTerm)
                .where('postcode', '<=', searchTerm + '\uf8ff')
                .orderBy('postcode')
                .limit(limitCount);

            // Search by suburb/city (array-contains for searchTerms)
            const textQuery = this.postcodesCollection
                .where('searchTerms', 'array-contains', searchLower)
                .limit(limitCount);

            const [postcodeResults, textResults] = await Promise.all([
                postcodeQuery.get(),
                textQuery.get()
            ]);

            // Combine and deduplicate results
            const resultsMap = new Map();
            
            postcodeResults.docs.forEach(doc => {
                resultsMap.set(doc.id, { id: doc.id, ...doc.data() });
            });
            
            textResults.docs.forEach(doc => {
                resultsMap.set(doc.id, { id: doc.id, ...doc.data() });
            });

            return Array.from(resultsMap.values()).slice(0, limitCount);
        } catch (error) {
            console.error('Error searching postcodes:', error);
            throw error;
        }
    }

    /**
     * Get postcode by exact postcode value
     * @param {string} postcodeValue - The exact postcode
     * @returns {Promise<Object|null>} Postcode object or null if not found
     */
    async getPostcodeByCode(postcodeValue) {
        if (!postcodeValue) return null;
        
        try {
            const snapshot = await this.postcodesCollection
                .where('postcode', '==', postcodeValue)
                .limit(1)
                .get();
            
            if (snapshot.empty) return null;
            
            const doc = snapshot.docs[0];
            return { id: doc.id, ...doc.data() };
        } catch (error) {
            console.error('Error getting postcode:', error);
            throw error;
        }
    }

    /**
     * Bulk import postcodes
     * @param {Array} postcodes - Array of postcode objects
     * @returns {Promise<number>} Number of imported postcodes
     */
    async bulkImportPostcodes(postcodes) {
        if (!Array.isArray(postcodes)) {
            throw new Error('postcodes must be an array');
        }

        const batchSize = 500;
        let imported = 0;
        
        for (let i = 0; i < postcodes.length; i += batchSize) {
            const batch = this.db.batch();
            const batchData = postcodes.slice(i, i + batchSize);
            
            batchData.forEach((postcodeData) => {
                const { postcode, suburb, city } = postcodeData;
                
                if (!postcode || !suburb || !city) {
                    return; // Skip invalid entries
                }
                
                const docRef = this.postcodesCollection.doc();
                const data = {
                    postcode: postcode.toString().trim(),
                    suburb: suburb.toString().trim(),
                    city: city.toString().trim(),
                    searchTerms: [
                        postcode.toString().toLowerCase().trim(),
                        suburb.toString().toLowerCase().trim(),
                        city.toString().toLowerCase().trim()
                    ],
                    createdAt: admin.firestore.FieldValue.serverTimestamp()
                };
                
                batch.set(docRef, data);
            });
            
            await batch.commit();
            imported += batchData.length;
            console.log(`Imported ${imported}/${postcodes.length} postcodes...`);
        }
        
        return imported;
    }

    /**
     * Get postcodes by city
     * @param {string} city - The city name
     * @param {number} limit - Maximum number of results
     * @returns {Promise<Array>} Array of postcode objects
     */
    async getPostcodesByCity(city, limit = 50) {
        try {
            const snapshot = await this.postcodesCollection
                .where('city', '==', city)
                .orderBy('postcode')
                .limit(limit)
                .get();
            
            return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        } catch (error) {
            console.error('Error getting postcodes by city:', error);
            throw error;
        }
    }

    /**
     * Check if postcodes collection has data
     * @returns {Promise<boolean>} True if postcodes exist
     */
    async hasPostcodes() {
        try {
            const snapshot = await this.postcodesCollection.limit(1).get();
            return !snapshot.empty;
        } catch (error) {
            console.error('Error checking postcodes:', error);
            return false;
        }
    }
}

module.exports = new PostcodeService();
